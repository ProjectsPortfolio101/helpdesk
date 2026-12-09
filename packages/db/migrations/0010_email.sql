-- Migration 0010_email (ARCH-01a, ADR 0002 and 0004).
-- Phase: expand. Reversible: yes, 0010_email.down.sql (drops the tables; their data is lost).
--
-- Email configuration and quarantine (EML-01 to EML-05, TEN-05). The PRD names email_domain and
-- allow_block_rule without columns; they hold only what the stories state, and the owning stories
-- add the rest with expand migrations.
-- Every policy below is the ADR 0002 rule: only rows of the tenant in app.tenant_id; unset or ''
-- matches no row.

-- email_domain: a sending domain a tenant has set up (EML-03).
CREATE TABLE email_domain (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  domain text NOT NULL CHECK (domain = lower(domain)),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, domain)
);
COMMENT ON TABLE email_domain IS 'Sending domains of one tenant. Tenant-owned (ADR 0002).';
CREATE TRIGGER email_domain_set_updated_at BEFORE UPDATE ON email_domain
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE email_domain ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_domain FORCE ROW LEVEL SECURITY;
-- Protects which domains a tenant sends from, and stops one tenant sending as another's domain.
CREATE POLICY email_domain_tenant_isolation ON email_domain
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON email_domain TO helpdesk_api, helpdesk_worker;

-- allow_block_rule: an address or a domain a tenant always accepts or always rejects (EML-05).
CREATE TABLE allow_block_rule (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  list text NOT NULL CHECK (list IN ('allow', 'block')),
  entry text NOT NULL CHECK (entry = lower(entry)), -- a domain (acme.com) or a full email address
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, list, entry)
);
COMMENT ON TABLE allow_block_rule IS 'Allowed and blocked senders; entries can be personal email addresses. Tenant-owned (ADR 0002).';
ALTER TABLE allow_block_rule ENABLE ROW LEVEL SECURITY;
ALTER TABLE allow_block_rule FORCE ROW LEVEL SECURITY;
-- Protects email addresses a tenant has listed, and keeps each tenant's sender rules its own.
CREATE POLICY allow_block_rule_tenant_isolation ON allow_block_rule
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON allow_block_rule TO helpdesk_api, helpdesk_worker;

-- suspended_email: an inbound email held back instead of becoming a ticket (EML-04). Kept 14 days.
-- The PRD column "from" is named from_address here because FROM is a reserved word.
CREATE TABLE suspended_email (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  from_address text NOT NULL,
  subject text,
  reason text NOT NULL,
  raw_storage_key text NOT NULL, -- the raw message in object storage (ADR 0004)
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, raw_storage_key),
  -- ADR 0004: the key is exactly tenants/<this row's tenant_id>/inbound-email/<lower-case uuid>,
  -- so a row can never point at another tenant's object. Anchored and case-sensitive (~).
  CONSTRAINT suspended_email_storage_key_format
    CHECK (raw_storage_key ~ ('^tenants/' || tenant_id::text
      || '/inbound-email/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
);
COMMENT ON TABLE suspended_email IS 'Quarantined inbound email; sender and subject are personal data. Tenant-owned (ADR 0002, 0004).';
CREATE INDEX suspended_email_created_idx ON suspended_email (tenant_id, created_at);
ALTER TABLE suspended_email ENABLE ROW LEVEL SECURITY;
ALTER TABLE suspended_email FORCE ROW LEVEL SECURITY;
-- Protects senders, subjects and the location of raw messages that never became tickets.
CREATE POLICY suspended_email_tenant_isolation ON suspended_email
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON suspended_email TO helpdesk_api, helpdesk_worker;
