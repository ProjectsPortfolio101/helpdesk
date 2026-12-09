-- Migration 0005_chat (ARCH-01a, ADR 0002).
-- Phase: expand. Reversible: yes, 0005_chat.down.sql (drops the table; its data is lost).

-- chat_session: the live state of one chat, 1:1 with its chat ticket. Messages are comment rows
-- ordered by comment.chat_seq; last_seq is the counter they are numbered from (CHT-05).
CREATE TABLE chat_session (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  ticket_id uuid NOT NULL,
  visitor_token_hash text, -- hash only; the token itself is never stored (SEC-03)
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'active', 'ended', 'visitor_left')),
  queued_at timestamptz NOT NULL DEFAULT now(),
  assigned_at timestamptz,
  ended_at timestamptz,
  last_seq integer NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, ticket_id),
  UNIQUE (tenant_id, visitor_token_hash),
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES ticket (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE chat_session IS 'Live chat state, 1:1 with a chat ticket. Tenant-owned (ADR 0002).';
CREATE INDEX chat_session_state_idx ON chat_session (tenant_id, state, queued_at);
ALTER TABLE chat_session ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_session FORCE ROW LEVEL SECURITY;
-- Protects who is chatting with a tenant right now and the hashes that identify their visitors.
-- A session reads and writes only rows of the tenant in app.tenant_id; unset or '' matches no row.
CREATE POLICY chat_session_tenant_isolation ON chat_session
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON chat_session TO helpdesk_api, helpdesk_worker;
