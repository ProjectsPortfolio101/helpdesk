-- Migration 0004_tickets (ARCH-01a, ADR 0002, 0003 and 0004).
-- Phase: expand. Reversible: yes, 0004_tickets.down.sql (drops the tables; their data is lost).
--
-- Tickets and what hangs off them. ticket_event is NOT here (ARCH-01b).
-- Every policy below is the ADR 0002 rule: only rows of the tenant in app.tenant_id; unset or ''
-- matches no row. Each policy comment says what a leak of that table would expose.

-- ticket_counter: the last ticket number handed out for one tenant (ADR 0003).
CREATE TABLE ticket_counter (
  tenant_id uuid PRIMARY KEY REFERENCES tenant (id) ON DELETE CASCADE,
  last_number integer NOT NULL CHECK (last_number >= 1)
);
COMMENT ON TABLE ticket_counter IS 'Last ticket number per tenant; locked while a ticket is inserted. Tenant-owned (ADR 0003).';
ALTER TABLE ticket_counter ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_counter FORCE ROW LEVEL SECURITY;
-- Protects ticket volume (a business figure) and stops one tenant moving another's numbering.
CREATE POLICY ticket_counter_tenant_isolation ON ticket_counter
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON ticket_counter TO helpdesk_api, helpdesk_worker;

-- next_ticket_number(): the next number for the tenant in app.tenant_id, starting at 1.
-- It is the DEFAULT of ticket.number, so no code path can create a ticket without one. The counter
-- row is locked until the inserting transaction ends: numbers are in order with no gaps, and a
-- rolled-back insert gives its number back. With no tenant context tenant_id is NULL and the
-- insert fails (fails closed). Runs as the caller, so RLS on ticket_counter applies.
CREATE FUNCTION next_ticket_number() RETURNS integer
LANGUAGE sql VOLATILE
SET search_path = pg_catalog, public
AS $$
  INSERT INTO ticket_counter (tenant_id, last_number)
  VALUES (nullif(current_setting('app.tenant_id', true), '')::uuid, 1)
  ON CONFLICT (tenant_id) DO UPDATE SET last_number = ticket_counter.last_number + 1
  RETURNING last_number
$$;

-- ticket: one row per customer request (TKT-01).
-- Product value lists (status, priority, type, channel, via) are defined in packages/domain; the
-- story that defines each one adds its CHECK constraint (NOT VALID, then VALIDATE).
CREATE TABLE ticket (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  number integer NOT NULL DEFAULT next_ticket_number(), -- shown to people as #42 (ADR 0003)
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  status_category text NOT NULL DEFAULT 'new', -- stored now for V1 custom statuses (TKT-01)
  priority text,
  type text,
  due_at timestamptz,
  requester_id uuid NOT NULL,
  submitter_id uuid,
  assignee_id uuid,
  group_id uuid,
  organization_id uuid,
  channel text NOT NULL,
  via text,
  tags text[] NOT NULL DEFAULT '{}',
  locale text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(), -- also the ETag for If-Match (PRD section 15)
  solved_at timestamptz,
  closed_at timestamptz,
  follow_up_of_id uuid,
  is_demo boolean NOT NULL DEFAULT false, -- TEN-04 sample data
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  -- A requester is never deleted while tickets exist: erasure redacts the user row instead (PRV-02).
  FOREIGN KEY (tenant_id, requester_id) REFERENCES "user" (tenant_id, id),
  FOREIGN KEY (tenant_id, submitter_id) REFERENCES "user" (tenant_id, id) ON DELETE SET NULL (submitter_id),
  FOREIGN KEY (tenant_id, assignee_id) REFERENCES "user" (tenant_id, id) ON DELETE SET NULL (assignee_id),
  FOREIGN KEY (tenant_id, group_id) REFERENCES "group" (tenant_id, id) ON DELETE SET NULL (group_id),
  FOREIGN KEY (tenant_id, organization_id) REFERENCES organization (tenant_id, id) ON DELETE SET NULL (organization_id),
  FOREIGN KEY (tenant_id, follow_up_of_id) REFERENCES ticket (tenant_id, id) ON DELETE SET NULL (follow_up_of_id)
);
COMMENT ON TABLE ticket IS 'Customer requests of one tenant. Tenant-owned (ADR 0002). Numbering: ADR 0003.';
CREATE INDEX ticket_status_group_idx ON ticket (tenant_id, status, group_id);
CREATE INDEX ticket_assignee_status_idx ON ticket (tenant_id, assignee_id, status);
CREATE INDEX ticket_requester_idx ON ticket (tenant_id, requester_id);
-- No GIN index on tags: array operators are not leakproof, so under RLS it would never be used
-- (ADR 0002). Filter tags after narrowing by status, group or assignee.
CREATE TRIGGER ticket_set_updated_at BEFORE UPDATE ON ticket
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE ticket ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket FORCE ROW LEVEL SECURITY;
-- Protects every customer request of a tenant: subjects, who asked and who handles it.
CREATE POLICY ticket_tenant_isolation ON ticket
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON ticket TO helpdesk_api, helpdesk_worker;

-- comment: a public reply, an internal note or a chat message on a ticket (TKT-03, CHT-05).
CREATE TABLE comment (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  ticket_id uuid NOT NULL,
  author_id uuid, -- NULL for system comments
  public boolean NOT NULL, -- false = internal note, never shown to end users
  body_md text NOT NULL,
  body_html text NOT NULL,
  channel text NOT NULL,
  ai_assisted boolean NOT NULL DEFAULT false,
  chat_seq integer, -- order inside a chat; NULL for non-chat comments
  client_msg_id text, -- sender's idempotency key for chat messages
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, ticket_id, client_msg_id), -- a retried send returns the existing row
  UNIQUE (tenant_id, ticket_id, chat_seq), -- two messages can never share a position
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES ticket (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, author_id) REFERENCES "user" (tenant_id, id)
);
COMMENT ON TABLE comment IS 'Replies, internal notes and chat messages. Message bodies are personal data. Tenant-owned (ADR 0002).';
CREATE INDEX comment_ticket_created_idx ON comment (tenant_id, ticket_id, created_at);
CREATE INDEX comment_author_idx ON comment (tenant_id, author_id);
ALTER TABLE comment ENABLE ROW LEVEL SECURITY;
ALTER TABLE comment FORCE ROW LEVEL SECURITY;
-- Protects message bodies, the most sensitive personal data in the product.
CREATE POLICY comment_tenant_isolation ON comment
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON comment TO helpdesk_api, helpdesk_worker;

-- attachment: the only record of one stored file (ADR 0004). Unattached while comment_id and
-- article_id are both NULL (uploaded, not yet referenced). The article_id foreign key is added in
-- 0008_kb.
CREATE TABLE attachment (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  comment_id uuid,
  article_id uuid,
  uploader_id uuid,
  filename text NOT NULL, -- as the person named it; shown in the UI, never part of the object key
  content_type text NOT NULL,
  size bigint NOT NULL CHECK (size >= 0), -- bytes
  storage_key text NOT NULL,
  scan_status text NOT NULL DEFAULT 'pending' CHECK (scan_status IN ('pending', 'clean', 'infected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, storage_key),
  CHECK (num_nonnulls(comment_id, article_id) <= 1),
  -- ADR 0004: the key is exactly tenants/<this row's tenant_id>/attachments/<lower-case uuid>, so a
  -- row can never point at another tenant's file (no "..", no empty or extra segments, no other
  -- kind). Anchored and case-sensitive (~). The tenant part is the row's own tenant_id; uuid::text
  -- is always lower case, so it is safe inside the pattern.
  CONSTRAINT attachment_storage_key_format
    CHECK (storage_key ~ ('^tenants/' || tenant_id::text
      || '/attachments/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')),
  -- No ON DELETE action on purpose: deleting a comment must not silently drop the only pointer to
  -- a stored file. The cleanup job deletes the object, then this row, then the comment (ADR 0004).
  FOREIGN KEY (tenant_id, comment_id) REFERENCES comment (tenant_id, id),
  FOREIGN KEY (tenant_id, uploader_id) REFERENCES "user" (tenant_id, id) ON DELETE SET NULL (uploader_id)
);
COMMENT ON TABLE attachment IS 'One row per stored file; downloadable only when scan_status is clean. Tenant-owned (ADR 0002, 0004).';
CREATE INDEX attachment_comment_idx ON attachment (tenant_id, comment_id);
CREATE INDEX attachment_article_idx ON attachment (tenant_id, article_id);
ALTER TABLE attachment ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachment FORCE ROW LEVEL SECURITY;
-- Protects file names and the keys that locate each tenant's files in object storage.
CREATE POLICY attachment_tenant_isolation ON attachment
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON attachment TO helpdesk_api, helpdesk_worker;

-- ticket_field: a custom field definition (ADM-03). Archived, never deleted.
CREATE TABLE ticket_field (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  key text NOT NULL, -- stable name used by rules as field:<key>
  type text NOT NULL,
  title text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]',
  flags jsonb NOT NULL DEFAULT '{}',
  position integer NOT NULL DEFAULT 0,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, key)
);
COMMENT ON TABLE ticket_field IS 'Custom ticket field definitions. Tenant-owned (ADR 0002).';
CREATE TRIGGER ticket_field_set_updated_at BEFORE UPDATE ON ticket_field
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE ticket_field ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_field FORCE ROW LEVEL SECURITY;
-- Protects how a tenant has configured its ticket form.
CREATE POLICY ticket_field_tenant_isolation ON ticket_field
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON ticket_field TO helpdesk_api, helpdesk_worker;

-- ticket_field_value: one custom field value on one ticket; one typed column is used per field type.
CREATE TABLE ticket_field_value (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  ticket_id uuid NOT NULL,
  field_id uuid NOT NULL,
  value_text text,
  value_num numeric,
  value_date date,
  value_bool boolean,
  value_options text[],
  PRIMARY KEY (tenant_id, ticket_id, field_id),
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES ticket (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, field_id) REFERENCES ticket_field (tenant_id, id)
);
COMMENT ON TABLE ticket_field_value IS 'Custom field values per ticket; may hold personal data. Tenant-owned (ADR 0002).';
CREATE INDEX ticket_field_value_field_idx ON ticket_field_value (tenant_id, field_id);
ALTER TABLE ticket_field_value ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_field_value FORCE ROW LEVEL SECURITY;
-- Protects structured ticket data such as order numbers, which can identify a person.
CREATE POLICY ticket_field_value_tenant_isolation ON ticket_field_value
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON ticket_field_value TO helpdesk_api, helpdesk_worker;

-- ticket_cc: people copied in on a ticket (TKT-05).
CREATE TABLE ticket_cc (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  ticket_id uuid NOT NULL,
  user_id uuid NOT NULL,
  PRIMARY KEY (tenant_id, ticket_id, user_id),
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES ticket (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, user_id) REFERENCES "user" (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE ticket_cc IS 'People copied in on tickets. Tenant-owned (ADR 0002).';
CREATE INDEX ticket_cc_user_idx ON ticket_cc (tenant_id, user_id);
ALTER TABLE ticket_cc ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_cc FORCE ROW LEVEL SECURITY;
-- Protects who can see which ticket: a CC gives a person access to the conversation.
CREATE POLICY ticket_cc_tenant_isolation ON ticket_cc
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON ticket_cc TO helpdesk_api, helpdesk_worker;

-- ticket_metrics: counters and first-time stamps per ticket, kept up to date in the event transaction.
CREATE TABLE ticket_metrics (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  ticket_id uuid NOT NULL,
  reopens integer NOT NULL DEFAULT 0,
  agent_replies integer NOT NULL DEFAULT 0,
  assignee_stations integer NOT NULL DEFAULT 0,
  group_stations integer NOT NULL DEFAULT 0,
  first_reply_at timestamptz,
  first_resolved_at timestamptz,
  full_resolution_minutes integer,
  PRIMARY KEY (tenant_id, ticket_id),
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES ticket (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE ticket_metrics IS 'Per-ticket counters for rules and reports, 1:1 with ticket. Tenant-owned (ADR 0002).';
ALTER TABLE ticket_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_metrics FORCE ROW LEVEL SECURITY;
-- Protects a tenant's performance figures.
CREATE POLICY ticket_metrics_tenant_isolation ON ticket_metrics
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON ticket_metrics TO helpdesk_api, helpdesk_worker;
