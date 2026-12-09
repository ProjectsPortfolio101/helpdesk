-- ARCH-02c auth spike schema. Throwaway: these tables exist only in the spike's Testcontainers
-- database and are NOT the production schema (that waits for ADR 0005 and ARCH-01a).
--
-- Shape under test: every auth table carries tenant_id and is isolated by Postgres RLS on the
-- per-transaction setting app.tenant_id. Better Auth never sees or sets tenant_id: the column
-- DEFAULT fills it from the setting and the policy's WITH CHECK refuses anything else.
--
-- Applied by the container superuser (the "migrator"). The harness then connects as spike_app,
-- which is NOSUPERUSER and NOBYPASSRLS, so the policies below are the only thing isolating tenants.

-- The role the spike (and, in production, the API) connects as. It owns nothing and cannot bypass RLS.
-- Created without a login here; the harness gives it a random per-run password (no secret in the repo).
CREATE ROLE spike_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;

-- Reads the tenant for the current transaction. NULL when unset or reset to '' by a pooled
-- connection, so every policy and default below fails closed (no rows, or a NOT NULL violation).
CREATE FUNCTION app_tenant_id() RETURNS uuid
  LANGUAGE sql STABLE
  RETURN NULLIF(current_setting('app.tenant_id', true), '')::uuid;

-- tenant: one row per workspace. The tenant IS the organisation an agent is a member of.
CREATE TABLE tenant (
  id   uuid PRIMARY KEY DEFAULT uuidv7(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL
);
-- A session can read only its own workspace row; the app role cannot create or change tenants here.
ALTER TABLE tenant ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_self ON tenant
  USING (id = app_tenant_id())
  WITH CHECK (id = app_tenant_id());

-- auth_user: one row per person PER TENANT (customer or agent). The same email at two tenants is
-- two rows with different ids. Email is unique inside a tenant only, never globally.
CREATE TABLE auth_user (
  id                 uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id          uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenant (id),
  name               text NOT NULL,
  email              text NOT NULL,
  email_verified     boolean NOT NULL DEFAULT false,
  image              text,
  two_factor_enabled boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_user_email_per_tenant UNIQUE (tenant_id, email),
  -- Target for the composite foreign keys below, so a child row can never point across tenants.
  CONSTRAINT auth_user_tenant_id_id UNIQUE (tenant_id, id)
);
-- Protects accounts: a tenant reads and writes only its own users. This is the policy the
-- "same email at two tenants" test relies on.
ALTER TABLE auth_user ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_user FORCE ROW LEVEL SECURITY;
CREATE POLICY auth_user_tenant_isolation ON auth_user
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());

-- auth_session: one row per signed-in session. token holds the SHA-256 hash of the session token,
-- never the token itself (SEC-03). tenant_id names the one organisation the session is valid for.
CREATE TABLE auth_session (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL DEFAULT app_tenant_id(),
  user_id    uuid NOT NULL,
  token      text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, user_id) REFERENCES auth_user (tenant_id, id) ON DELETE CASCADE
);
-- Protects sessions: a session token presented to another tenant finds no row, so it is signed out there.
ALTER TABLE auth_session ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_session FORCE ROW LEVEL SECURITY;
CREATE POLICY auth_session_tenant_isolation ON auth_session
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());

-- auth_account: one row per way of signing in. provider_id 'credential' holds the argon2id password
-- hash; provider_id 'google' holds a linked Google identity, where account_id is the provider subject.
CREATE TABLE auth_account (
  id                       uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id                uuid NOT NULL DEFAULT app_tenant_id(),
  user_id                  uuid NOT NULL,
  account_id               text NOT NULL,
  provider_id              text NOT NULL,
  access_token             text,
  refresh_token            text,
  id_token                 text,
  access_token_expires_at  timestamptz,
  refresh_token_expires_at timestamptz,
  scope                    text,
  password                 text,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, user_id) REFERENCES auth_user (tenant_id, id) ON DELETE CASCADE,
  -- A provider identity links to at most one account per tenant (IAM-03a).
  CONSTRAINT auth_account_identity_per_tenant UNIQUE (tenant_id, provider_id, account_id)
);
-- Protects credentials and identity links: password hashes and Google links never cross tenants.
ALTER TABLE auth_account ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_account FORCE ROW LEVEL SECURITY;
CREATE POLICY auth_account_tenant_isolation ON auth_account
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());

-- auth_verification: short-lived values (OAuth state, later reset and invite tokens).
CREATE TABLE auth_verification (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenant (id),
  identifier text NOT NULL,
  value      text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Protects one-time values: an OAuth state or reset token minted for one tenant is unusable at another.
ALTER TABLE auth_verification ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_verification FORCE ROW LEVEL SECURITY;
CREATE POLICY auth_verification_tenant_isolation ON auth_verification
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());

-- auth_two_factor: one row per user with TOTP. secret and backup_codes are stored encrypted (SEC-03).
CREATE TABLE auth_two_factor (
  id                        uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id                 uuid NOT NULL DEFAULT app_tenant_id(),
  user_id                   uuid NOT NULL,
  secret                    text NOT NULL,
  backup_codes              text NOT NULL,
  verified                  boolean NOT NULL DEFAULT true,
  failed_verification_count integer NOT NULL DEFAULT 0,
  locked_until              timestamptz,
  FOREIGN KEY (tenant_id, user_id) REFERENCES auth_user (tenant_id, id) ON DELETE CASCADE
);
-- Protects second factors: one tenant's admin can never read or reset another tenant's TOTP secret.
ALTER TABLE auth_two_factor ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_two_factor FORCE ROW LEVEL SECURITY;
CREATE POLICY auth_two_factor_tenant_isolation ON auth_two_factor
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());

-- membership: the agent's membership in the tenant's organisation, with a role. Customers have no
-- row here. Ours, not Better Auth's: capability checks read role from here (packages/domain).
CREATE TABLE membership (
  tenant_id  uuid NOT NULL DEFAULT app_tenant_id(),
  user_id    uuid NOT NULL,
  role       text NOT NULL CHECK (role IN ('owner', 'admin', 'agent')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES auth_user (tenant_id, id) ON DELETE CASCADE
);
-- Protects roles: a membership is visible and writable only inside its own tenant.
ALTER TABLE membership ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_tenant_isolation ON membership
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());

-- The app role gets row access only; it cannot alter tables, policies or roles.
GRANT SELECT ON tenant TO spike_app;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON auth_user, auth_session, auth_account, auth_verification, auth_two_factor, membership
  TO spike_app;
