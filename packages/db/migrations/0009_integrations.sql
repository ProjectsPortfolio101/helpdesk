-- Migration 0009_integrations (ARCH-01a, ADR 0002).
-- Phase: expand. Reversible: yes, 0009_integrations.down.sql (drops the tables; their data is lost).
--
-- Outbound webhooks and Slack (INT-01, INT-03).
-- Every policy below is the ADR 0002 rule: only rows of the tenant in app.tenant_id; unset or ''
-- matches no row.

-- webhook: an endpoint a tenant wants its ticket events sent to.
CREATE TABLE webhook (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  url text NOT NULL,
  events text[] NOT NULL DEFAULT '{}',
  secret_enc text NOT NULL, -- signing secret, AES-256-GCM ciphertext (SEC-03); never plain text
  active boolean NOT NULL DEFAULT true,
  failure_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);
COMMENT ON TABLE webhook IS 'Outbound webhook endpoints and their encrypted secrets. Tenant-owned (ADR 0002).';
CREATE TRIGGER webhook_set_updated_at BEFORE UPDATE ON webhook
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE webhook ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook FORCE ROW LEVEL SECURITY;
-- Protects signing secrets, and stops one tenant's events being delivered to another's endpoint.
CREATE POLICY webhook_tenant_isolation ON webhook
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON webhook TO helpdesk_api, helpdesk_worker;

-- webhook_delivery: one attempt to deliver one event to one webhook.
CREATE TABLE webhook_delivery (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  webhook_id uuid NOT NULL,
  event_id uuid NOT NULL, -- the outbox event; its foreign key arrives with the outbox table (ARCH-01b)
  attempt integer NOT NULL DEFAULT 1,
  status_code integer,
  latency_ms integer,
  response_snippet text,
  next_attempt_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, webhook_id) REFERENCES webhook (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE webhook_delivery IS 'Webhook delivery attempts and responses. Tenant-owned (ADR 0002).';
CREATE INDEX webhook_delivery_webhook_idx ON webhook_delivery (tenant_id, webhook_id, created_at);
ALTER TABLE webhook_delivery ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_delivery FORCE ROW LEVEL SECURITY;
-- Protects response snippets from a tenant's own systems.
CREATE POLICY webhook_delivery_tenant_isolation ON webhook_delivery
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON webhook_delivery TO helpdesk_api, helpdesk_worker;

-- slack_connection: where a tenant's Slack alerts go. The PRD names the table without columns;
-- INT-03 adds what it needs with expand migrations.
CREATE TABLE slack_connection (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  channel text NOT NULL,
  secret_enc text, -- Slack credential, AES-256-GCM ciphertext (SEC-03)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);
COMMENT ON TABLE slack_connection IS 'Slack destination and encrypted credential. Tenant-owned (ADR 0002).';
CREATE TRIGGER slack_connection_set_updated_at BEFORE UPDATE ON slack_connection
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE slack_connection ENABLE ROW LEVEL SECURITY;
ALTER TABLE slack_connection FORCE ROW LEVEL SECURITY;
-- Protects a credential that can post into a tenant's Slack workspace.
CREATE POLICY slack_connection_tenant_isolation ON slack_connection
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON slack_connection TO helpdesk_api, helpdesk_worker;
