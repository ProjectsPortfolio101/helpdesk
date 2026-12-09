-- Migration 0002_tenancy (ARCH-01a, ADR 0002).
-- Phase: expand. Reversible: yes, 0002_tenancy.down.sql (drops the tables; their data is lost).

-- tenant: the registry of workspaces. GLOBAL table (no tenant_id, no RLS) because the API must turn
-- a host name into a tenant id before any tenant context exists. It holds nothing private: a
-- subdomain is public by nature. Every setting lives in tenant_settings, behind RLS.
CREATE TABLE tenant (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  -- Lowercase letters, digits and hyphens, 3 to 63 characters, no hyphen at either end (a DNS label).
  subdomain text NOT NULL UNIQUE CHECK (subdomain ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'),
  region text NOT NULL DEFAULT 'eu' CHECK (region = 'eu'), -- fixed to eu in the MVP (PRD section 14)
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE tenant IS 'Registry of workspaces: id and subdomain only. Global on purpose (ADR 0002).';
-- The API creates a tenant at signup and both roles resolve subdomains. Nobody updates or deletes a
-- tenant as an app role: deleting one cascades to every table, so it is a migrator-only operation.
GRANT SELECT, INSERT ON tenant TO helpdesk_api;
GRANT SELECT ON tenant TO helpdesk_worker;

-- tenant_settings: one row per tenant with everything the owner configures (PRD "tenant" columns).
CREATE TABLE tenant_settings (
  tenant_id uuid PRIMARY KEY REFERENCES tenant (id) ON DELETE CASCADE,
  name text NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  default_locale text NOT NULL DEFAULT 'en',
  locales text[] NOT NULL DEFAULT ARRAY['en'],
  access_mode text NOT NULL DEFAULT 'open' CHECK (access_mode IN ('open', 'restricted', 'closed')), -- TEN-05
  ai_enabled boolean NOT NULL DEFAULT false,
  ai_token_budget bigint,
  retention_months integer,
  widget_secret_hash text, -- hash only; the secret itself is shown once and never stored (SEC-03)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE tenant_settings IS 'Per-tenant settings, 1:1 with tenant. Tenant-owned (ADR 0002).';
CREATE TRIGGER tenant_settings_set_updated_at BEFORE UPDATE ON tenant_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE tenant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_settings FORCE ROW LEVEL SECURITY;
-- Protects settings and the widget secret hash: a session reads and writes only the row of the
-- tenant named in app.tenant_id. Unset or '' compares with NULL, so it matches no row.
CREATE POLICY tenant_settings_tenant_isolation ON tenant_settings
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_settings TO helpdesk_api, helpdesk_worker;
