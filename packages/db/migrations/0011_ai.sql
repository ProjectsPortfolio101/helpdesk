-- Migration 0011_ai (ARCH-01a, ADR 0002).
-- Phase: expand. Reversible: yes, 0011_ai.down.sql (drops the tables; their data is lost).
--
-- AI call log and the intent list (AI-01, AI-04).
-- Every policy below is the ADR 0002 rule: only rows of the tenant in app.tenant_id; unset or ''
-- matches no row.

-- ai_call_log: one row per call to a language model, with redacted input and output. Kept 30 days.
CREATE TABLE ai_call_log (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  ticket_id uuid,
  feature text NOT NULL,
  model text NOT NULL,
  template_version text NOT NULL,
  tokens_in integer,
  tokens_out integer,
  latency_ms integer,
  prompt_redacted text,
  output_redacted text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  -- The log outlives a deleted ticket until its own 30-day retention removes it.
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES ticket (tenant_id, id) ON DELETE SET NULL (ticket_id)
);
COMMENT ON TABLE ai_call_log IS 'Language-model calls with redacted text and token counts. Tenant-owned (ADR 0002).';
CREATE INDEX ai_call_log_created_idx ON ai_call_log (tenant_id, created_at);
CREATE INDEX ai_call_log_ticket_idx ON ai_call_log (tenant_id, ticket_id);
ALTER TABLE ai_call_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_call_log FORCE ROW LEVEL SECURITY;
-- Protects prompt and output text (redacted, but still derived from customer messages) and a
-- tenant's AI spend.
CREATE POLICY ai_call_log_tenant_isolation ON ai_call_log
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON ai_call_log TO helpdesk_api, helpdesk_worker;

-- intent: the list of intents the AI may suggest for a ticket; admins edit it (AI-04). The PRD
-- names the table without columns; AI-04 adds what it needs with expand migrations.
CREATE TABLE intent (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  key text NOT NULL, -- for example refund_request; used in rule conditions
  title text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, key)
);
COMMENT ON TABLE intent IS 'AI intent list of one tenant. Tenant-owned (ADR 0002).';
CREATE TRIGGER intent_set_updated_at BEFORE UPDATE ON intent
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE intent ENABLE ROW LEVEL SECURITY;
ALTER TABLE intent FORCE ROW LEVEL SECURITY;
-- Protects how a tenant classifies its customers' requests.
CREATE POLICY intent_tenant_isolation ON intent
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON intent TO helpdesk_api, helpdesk_worker;
