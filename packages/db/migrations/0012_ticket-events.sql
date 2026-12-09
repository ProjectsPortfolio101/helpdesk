-- Migration 0012_ticket-events (ARCH-01b, ADR 0006; tenancy ADR 0002, IDs ADR 0003).
-- Phase: expand. Reversible: yes, 0012_ticket-events.down.sql (drops the table; history is lost).
--
-- ticket_event: the append-only history of every ticket (TKT-02). Append-only is enforced by
-- grants, not by triggers: the app roles hold SELECT and INSERT only, so UPDATE, DELETE and
-- TRUNCATE are refused with 42501 before any row is looked at (ADR 0006 section 2).
-- The policy below is the ADR 0002 rule: only rows of the tenant in app.tenant_id; unset or ''
-- matches no row.

-- ticket_event: one row per step, that is everything one source changed on one ticket in one go.
-- ticket stays the source of truth; this log explains it. Rows live as long as their ticket.
CREATE TABLE ticket_event (
  -- The default lets helpers omit tenant_id; the policy still refuses a wrong value (ADR 0002).
  tenant_id uuid NOT NULL DEFAULT nullif(current_setting('app.tenant_id', true), '')::uuid
    REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(), -- always made by the database for this table (ADR 0003)
  ticket_id uuid NOT NULL,
  -- Position in the ticket's history, 1, 2, 3 with no gaps. Set by ticket_event_assign_seq(); a
  -- supplied value is ignored. The default is a placeholder: if the trigger is ever missing, the
  -- CHECK fails the insert instead of storing a wrong order.
  seq integer NOT NULL DEFAULT 0 CHECK (seq >= 1),
  -- What made the change: exactly the CLAUDE.md values; rule ids are lower-case UUIDs. No foreign
  -- key to the rule: history must outlive a deleted rule.
  source text NOT NULL
    CHECK (source ~ '^(agent|ai|api|system|(rule:trigger|automation|macro):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'),
  actor_id uuid, -- the person whose action it was; NULL when no person acted
  comment_id uuid, -- the comment this step added, if any; bodies stay in comment
  -- {"changes":[{"field","from","to"}]}: ids, enum values, numbers, booleans and timestamps only.
  -- Never changed after insert, by anyone.
  payload jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(payload) = 'object'),
  -- Text a person typed (old and new subject, text custom fields), keyed by field. The only
  -- content erasure (PRV-02) removes.
  free_text jsonb CHECK (free_text IS NULL OR jsonb_typeof(free_text) = 'object'),
  redacted_at timestamptz, -- when erasure blanked free_text
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, ticket_id, seq),
  CHECK (redacted_at IS NULL OR free_text IS NULL),
  CHECK (source <> 'agent' OR actor_id IS NOT NULL),
  -- History goes only with its ticket (retention, PRV-03), never on its own.
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES ticket (tenant_id, id) ON DELETE CASCADE,
  -- No action on purpose, never SET NULL: that would be an update path into history.
  FOREIGN KEY (tenant_id, actor_id) REFERENCES "user" (tenant_id, id),
  FOREIGN KEY (tenant_id, comment_id) REFERENCES comment (tenant_id, id)
);
COMMENT ON TABLE ticket_event IS 'Append-only ticket history, one row per step, ordered by seq. App roles may only SELECT and INSERT. Tenant-owned (ADR 0002, 0006).';
-- "Everything this person did" and the erasure job's lookups by actor.
CREATE INDEX ticket_event_actor_idx ON ticket_event (tenant_id, actor_id, created_at);
-- Lets deleting comments in bulk (PRV-03) check this foreign key without scanning the log.
CREATE INDEX ticket_event_comment_idx ON ticket_event (tenant_id, comment_id) WHERE comment_id IS NOT NULL;

-- ticket_event_assign_seq(): gives each new row the next seq of its ticket (ADR 0006 section 1),
-- the same idea as next_ticket_number() (ADR 0003). It locks the ticket row first, so writers to
-- one ticket queue and the order has no gaps; UNIQUE (tenant_id, ticket_id, seq) refuses a
-- duplicate whatever the code does. Relies on READ COMMITTED, which withTenant uses.
-- Runs as the caller (SECURITY INVOKER), so RLS and the caller's grants apply; fixed search_path.
CREATE FUNCTION ticket_event_assign_seq() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM 1 FROM public.ticket
    WHERE tenant_id = NEW.tenant_id AND id = NEW.ticket_id
    FOR NO KEY UPDATE;
  SELECT coalesce(max(seq), 0) + 1 INTO NEW.seq
    FROM public.ticket_event
    WHERE tenant_id = NEW.tenant_id AND ticket_id = NEW.ticket_id;
  RETURN NEW;
END $$;
CREATE TRIGGER ticket_event_assign_seq BEFORE INSERT ON ticket_event
  FOR EACH ROW EXECUTE FUNCTION ticket_event_assign_seq();

ALTER TABLE ticket_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_event FORCE ROW LEVEL SECURITY;
-- Protects who did what on every ticket of a tenant, and the typed text kept in free_text.
CREATE POLICY ticket_event_tenant_isolation ON ticket_event
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
-- Append-only (ADR 0006 section 2): no UPDATE, DELETE, TRUNCATE, REFERENCES or TRIGGER for anyone
-- but the owner. Erasure arrives with PRV-02a as a fixed function, never as an UPDATE grant here.
REVOKE ALL ON ticket_event FROM PUBLIC, helpdesk_api, helpdesk_worker;
GRANT SELECT, INSERT ON ticket_event TO helpdesk_api, helpdesk_worker;
