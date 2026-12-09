-- Migration 0014_audit (ARCH-01b, ADR 0007; tenancy ADR 0002, IDs ADR 0003).
-- Phase: expand. Reversible: yes, 0014_audit.down.sql (drops the table; the audit trail is lost).
--
-- audit_event: who did what and when in one workspace, kept 400 days (PRV-04, OBS-04).
-- Append-only by grants, as ticket_event (ADR 0006 section 2): the app roles hold SELECT and
-- INSERT only, so UPDATE, DELETE and TRUNCATE are refused with 42501. Written in the same
-- transaction as the action it records, never through the outbox (ADR 0007 section 3).
-- The 400-day purge and the 30-day IP blanking arrive with PRV-04 as fixed functions, not here.
-- The policy below is the ADR 0002 rule: only rows of the tenant in app.tenant_id; unset or ''
-- matches no row.

-- audit_event: one row per audited action. Configuration, never people: a person is always an id;
-- never a secret, a token, a customer's name, email address or message text (ADR 0007 section 1).
CREATE TABLE audit_event (
  tenant_id uuid NOT NULL DEFAULT nullif(current_setting('app.tenant_id', true), '')::uuid
    REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  -- The screen's first filter; fixed when the row is written.
  area text NOT NULL CHECK (area IN ('sign_in', 'team', 'rules', 'settings', 'data')),
  action text NOT NULL CHECK (action ~ '^[a-z][a-z_]*\.[a-z][a-z_]*$'), -- thing.verb, e.g. session.created
  -- system = a worker job; anonymous = nobody signed in (a failed sign-in).
  actor_type text NOT NULL CHECK (actor_type IN ('user', 'system', 'anonymous')),
  -- No foreign key, on purpose: nothing that happens to a user row may touch the log.
  actor_id uuid,
  target_type text CHECK (target_type ~ '^[a-z][a-z_]*$'), -- user, trigger, sla_policy, ...
  target_id uuid, -- no foreign key: the log outlives a deleted rule
  before jsonb, -- the object before a change to roles, rules, settings or identities
  after jsonb, -- and after it; NULL for sign-ins
  -- Facts with no personal data: counts, the reason a sign-in failed, the provider linked.
  details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'),
  ip inet, -- personal data: blanked after 30 days (PRIV-01); NULL for worker jobs
  -- HMAC-SHA-256 of tenant id and address (key AUDIT_IP_HASH_KEY), hex; kept for the row's life.
  ip_hash text CHECK (ip_hash ~ '^[0-9a-f]{64}$'),
  user_agent text CHECK (char_length(user_agent) <= 512),
  -- Always now(): audit_event_stamp() overwrites any supplied value, so an entry cannot be backdated.
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CHECK ((actor_type = 'user') = (actor_id IS NOT NULL)),
  CHECK (target_id IS NULL OR target_type IS NOT NULL)
);
COMMENT ON TABLE audit_event IS 'Append-only audit log of one workspace, kept 400 days. App roles may only SELECT and INSERT. Tenant-owned (ADR 0002, 0007).';
-- Indexes for the audit log filters (ADR 0007 section 5). Every list is ORDER BY created_at DESC,
-- id DESC with a cursor on (created_at, id).
-- The default list, a date range and the nightly purge.
CREATE INDEX audit_event_time_idx ON audit_event (tenant_id, created_at DESC, id DESC);
-- Area, and action type inside an area.
CREATE INDEX audit_event_area_idx ON audit_event (tenant_id, area, created_at DESC, id DESC);
-- "Everything this person did."
CREATE INDEX audit_event_actor_idx ON audit_event (tenant_id, actor_id, created_at DESC, id DESC);
-- "Who changed this rule" (RUL-07, journey J5).
CREATE INDEX audit_event_target_idx ON audit_event (tenant_id, target_type, target_id, created_at DESC, id DESC);

-- audit_event_stamp(): sets created_at to the transaction time on every insert, whatever the
-- caller supplied. Runs as the caller (SECURITY INVOKER); fixed search_path.
CREATE FUNCTION audit_event_stamp() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.created_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER audit_event_stamp BEFORE INSERT ON audit_event
  FOR EACH ROW EXECUTE FUNCTION audit_event_stamp();

ALTER TABLE audit_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_event FORCE ROW LEVEL SECURITY;
-- Protects who did what in a workspace, the IP addresses of its people and its configuration
-- history. Who may read it within the workspace (admins and the owner) is checked in the API.
CREATE POLICY audit_event_tenant_isolation ON audit_event
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
-- Append-only (ADR 0007 section 2): no UPDATE, DELETE, TRUNCATE, REFERENCES or TRIGGER for anyone
-- but the owner.
REVOKE ALL ON audit_event FROM PUBLIC, helpdesk_api, helpdesk_worker;
GRANT SELECT, INSERT ON audit_event TO helpdesk_api, helpdesk_worker;
