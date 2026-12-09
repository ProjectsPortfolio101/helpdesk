-- Migration 0003_identity (ARCH-01a, ADR 0002 and 0003).
-- Phase: expand. Reversible: yes, 0003_identity.down.sql (drops the tables; their data is lost).
--
-- People and how they are grouped. Credentials, sessions and identity links are NOT here: the auth
-- tables wait for ADR 0005 (ARCH-02c) and will reference "user" (tenant_id, id).
-- "user" and "group" are reserved words in SQL: always write them in double quotes.
--
-- Every policy below is the same rule (ADR 0002): a session reads and writes only rows whose
-- tenant_id equals app.tenant_id; when the setting is unset or '' it compares with NULL and no row
-- matches. The comment on each policy says what that table holds, so what a leak would expose.

-- organization: a customer company that end users belong to (ADM-02).
CREATE TABLE organization (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  name text NOT NULL,
  tier text,
  tags text[] NOT NULL DEFAULT '{}',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);
COMMENT ON TABLE organization IS 'Customer companies of one tenant. Tenant-owned (ADR 0002).';
CREATE TRIGGER organization_set_updated_at BEFORE UPDATE ON organization
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE organization ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization FORCE ROW LEVEL SECURITY;
-- Protects a tenant's customer list and its private notes about each company.
CREATE POLICY organization_tenant_isolation ON organization
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON organization TO helpdesk_api, helpdesk_worker;

-- organization_domain: email domains that map new end users to an organization. Unique per tenant.
CREATE TABLE organization_domain (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  domain text NOT NULL CHECK (domain = lower(domain)),
  organization_id uuid NOT NULL,
  PRIMARY KEY (tenant_id, domain),
  FOREIGN KEY (tenant_id, organization_id) REFERENCES organization (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE organization_domain IS 'Email domains of an organization. Tenant-owned (ADR 0002).';
CREATE INDEX organization_domain_organization_idx ON organization_domain (tenant_id, organization_id);
ALTER TABLE organization_domain ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_domain FORCE ROW LEVEL SECURITY;
-- Protects which companies a tenant serves.
CREATE POLICY organization_domain_tenant_isolation ON organization_domain
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON organization_domain TO helpdesk_api, helpdesk_worker;

-- "user": every person of one tenant: end users (customers), agents, admins and the owner.
-- The same email at two tenants is two unrelated rows. Agent-only columns are NULL for end users.
CREATE TABLE "user" (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  role text NOT NULL CHECK (role IN ('end_user', 'agent', 'admin', 'owner')),
  -- Plain text kept in lower case, not citext: citext equality is not leakproof, so under RLS it
  -- cannot use an index (ADR 0002, measured on PostgreSQL 18).
  email text CHECK (email = lower(email)),
  name text NOT NULL,
  locale text,
  timezone text,
  ticket_scope text, -- agents only (IAM-06)
  chat_capacity integer, -- agents only (CHT-04)
  presence text, -- agents only (WS-05)
  organization_id uuid,
  tags text[] NOT NULL DEFAULT '{}',
  is_verified boolean NOT NULL DEFAULT false,
  erased_at timestamptz, -- set by erasure (PRV-02); the row stays so tickets keep a requester
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, email),
  FOREIGN KEY (tenant_id, organization_id) REFERENCES organization (tenant_id, id)
    ON DELETE SET NULL (organization_id)
);
COMMENT ON TABLE "user" IS 'People of one tenant: customers and staff. Personal data. Tenant-owned (ADR 0002).';
CREATE INDEX user_organization_idx ON "user" (tenant_id, organization_id);
CREATE TRIGGER user_set_updated_at BEFORE UPDATE ON "user"
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE "user" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user" FORCE ROW LEVEL SECURITY;
-- Protects personal data: names and email addresses of a tenant's customers and staff.
CREATE POLICY user_tenant_isolation ON "user"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "user" TO helpdesk_api, helpdesk_worker;

-- "group": a team of agents that tickets are routed to (ADM-01).
CREATE TABLE "group" (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);
COMMENT ON TABLE "group" IS 'Agent teams of one tenant. Tenant-owned (ADR 0002).';
CREATE TRIGGER group_set_updated_at BEFORE UPDATE ON "group"
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE "group" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "group" FORCE ROW LEVEL SECURITY;
-- Protects a tenant's team structure.
CREATE POLICY group_tenant_isolation ON "group"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "group" TO helpdesk_api, helpdesk_worker;

-- group_membership: which agent is in which group.
CREATE TABLE group_membership (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  group_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, group_id, user_id),
  FOREIGN KEY (tenant_id, group_id) REFERENCES "group" (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, user_id) REFERENCES "user" (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE group_membership IS 'Agent membership of groups. Tenant-owned (ADR 0002).';
CREATE INDEX group_membership_user_idx ON group_membership (tenant_id, user_id);
ALTER TABLE group_membership ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_membership FORCE ROW LEVEL SECURITY;
-- Protects who works in which team; agent ticket scope (IAM-06) is computed from it.
CREATE POLICY group_membership_tenant_isolation ON group_membership
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON group_membership TO helpdesk_api, helpdesk_worker;
