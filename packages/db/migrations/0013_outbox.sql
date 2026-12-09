-- Migration 0013_outbox (ARCH-01b, ADR 0006 section 4; tenancy ADR 0002, IDs ADR 0003).
-- Phase: expand. Reversible: yes, loses the webhook delivery log. 0013_outbox.down.sql drops the
-- table, the webhook_delivery foreign key and its index, and empties webhook_delivery: pending
-- events are lost, and so is every delivery attempt, because each one points at an outbox event
-- that no longer exists. Keeping those rows would make this migration fail on the way back up.
--
-- outbox_event: the transactional outbox. A use case inserts the event in the same transaction as
-- the change, so a side effect happens if the change commits and never if it rolls back. The relay
-- in apps/worker claims rows (FOR UPDATE SKIP LOCKED inside withTenant) and hands them to BullMQ.
-- Delivery is at least once; outbox_event.id plus the consumer's name is the idempotency key.
-- Not append-only: the relay marks rows sent or dead, and retention removes old ones.
-- The policy below is the ADR 0002 rule: only rows of the tenant in app.tenant_id; unset or ''
-- matches no row.

-- outbox_event: one row per side-effect event (resource.action, PRD section 15).
CREATE TABLE outbox_event (
  -- Every row carries its tenant; the worker sets app.tenant_id from it before acting.
  tenant_id uuid NOT NULL DEFAULT nullif(current_setting('app.tenant_id', true), '')::uuid
    REFERENCES tenant (id) ON DELETE CASCADE,
  -- The event id: the consumer idempotency key and the webhook X-Helpdesk-Event-Id.
  id uuid NOT NULL DEFAULT uuidv7(),
  type text NOT NULL CHECK (type ~ '^[a-z][a-z_]*\.[a-z][a-z_]*$'), -- e.g. ticket.status_changed
  -- Thin: ids, enum values and ticket_event_seq. No names, email addresses or message text.
  payload jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(payload) = 'object'),
  -- pending = waiting for the relay; sent = handed to BullMQ; dead = the dead-letter state.
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'dead')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0), -- hand-over attempts so far
  available_at timestamptz NOT NULL DEFAULT now(), -- not claimed before this time (backoff)
  last_error text CHECK (char_length(last_error) <= 200), -- an error code, never payload content
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz, -- when it was handed over
  PRIMARY KEY (tenant_id, id),
  CHECK ((status = 'sent') = (published_at IS NOT NULL))
);
COMMENT ON TABLE outbox_event IS 'Transactional outbox: side-effect events written with the change, relayed to BullMQ at least once. Tenant-owned (ADR 0002, 0006).';
-- The relay's claim query: pending rows of one tenant in available_at order.
CREATE INDEX outbox_event_pending_idx ON outbox_event (tenant_id, available_at, id) WHERE status = 'pending';
-- The dead-letter list an admin requeues from (OPS-03).
CREATE INDEX outbox_event_dead_idx ON outbox_event (tenant_id, id) WHERE status = 'dead';

-- outbox_event_notify(): the relay's doorbell. Postgres delivers the notification only at COMMIT,
-- once per tenant per transaction (identical payloads are merged), and not at all on ROLLBACK.
-- A missed doorbell is caught by the relay's 30-second sweep. Carries the tenant id only.
-- Runs as the caller (SECURITY INVOKER); fixed search_path.
CREATE FUNCTION outbox_event_notify() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM pg_notify('outbox_event', NEW.tenant_id::text);
  RETURN NULL;
END $$;
CREATE TRIGGER outbox_event_notify AFTER INSERT ON outbox_event
  FOR EACH ROW EXECUTE FUNCTION outbox_event_notify();

ALTER TABLE outbox_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbox_event FORCE ROW LEVEL SECURITY;
-- Protects what happened in a tenant and when, and stops a worker relaying one tenant's event
-- with another tenant's context: a wrong (tenant, event id) pair finds no row.
CREATE POLICY outbox_event_tenant_isolation ON outbox_event
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE ALL ON outbox_event FROM PUBLIC, helpdesk_api, helpdesk_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON outbox_event TO helpdesk_api, helpdesk_worker;

-- The foreign key 0009_integrations left open: each delivery attempt belongs to one outbox event
-- of the same tenant. Before G4 the table holds demo rows only. Rows that point at missing outbox
-- events (a database seeded before this migration) must be removed first, as 0013_outbox.down.sql
-- does: a superuser migrator fails here on them, and a non-superuser migrator does not even see
-- them, because the check runs under the forced RLS of webhook_delivery with app.tenant_id unset
-- (checked by hand on Postgres 18.7, 9 Dec 2026). The constraint then says VALID while orphans exist.
-- Do not copy this NOT VALID then VALIDATE pair for a large populated table. The runner puts the
-- whole migration in one transaction, so the ACCESS EXCLUSIVE lock from ADD CONSTRAINT is still
-- held while VALIDATE scans: no locking benefit over a plain ADD CONSTRAINT. The benefit needs
-- VALIDATE in a separate, later migration (its own transaction).
ALTER TABLE webhook_delivery
  ADD CONSTRAINT webhook_delivery_event_fkey FOREIGN KEY (tenant_id, event_id)
  REFERENCES outbox_event (tenant_id, id) ON DELETE CASCADE NOT VALID;
ALTER TABLE webhook_delivery VALIDATE CONSTRAINT webhook_delivery_event_fkey;
-- Supports the cascade: each outbox row the retention job deletes (ADR 0006 section 5) finds its
-- delivery attempts through this index instead of scanning webhook_delivery. Also serves "the
-- attempts for this event" in the delivery log and redelivery.
CREATE INDEX webhook_delivery_event_idx ON webhook_delivery (tenant_id, event_id);
