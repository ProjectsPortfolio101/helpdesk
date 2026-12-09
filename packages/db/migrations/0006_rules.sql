-- Migration 0006_rules (ARCH-01a, ADR 0002).
-- Phase: expand. Reversible: yes, 0006_rules.down.sql (drops the tables; their data is lost).
--
-- Views, macros, triggers and automations (RUL-01 to RUL-04). Condition and action JSON is
-- validated by the shared Zod schemas in packages/api-spec before it is stored.
-- A view has conditions, columns and a sort; a macro has actions; triggers and automations have
-- both. Views and macros can be personal or shared with groups; triggers and automations are
-- always tenant-wide, so they carry no visibility columns.
-- Every policy below is the ADR 0002 rule: only rows of the tenant in app.tenant_id; unset or ''
-- matches no row.

-- view: a saved ticket list.
CREATE TABLE view (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  title text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  visibility text NOT NULL DEFAULT 'all' CHECK (visibility IN ('all', 'groups', 'user')),
  visibility_group_ids uuid[] NOT NULL DEFAULT '{}', -- used when visibility = 'groups'
  visibility_user_id uuid, -- used when visibility = 'user' (a personal view)
  conditions jsonb NOT NULL,
  columns jsonb NOT NULL DEFAULT '[]',
  sort jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, visibility_user_id) REFERENCES "user" (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE view IS 'Saved ticket lists, shared or personal. Tenant-owned (ADR 0002).';
CREATE INDEX view_visibility_user_idx ON view (tenant_id, visibility_user_id);
CREATE TRIGGER view_set_updated_at BEFORE UPDATE ON view
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE view ENABLE ROW LEVEL SECURITY;
ALTER TABLE view FORCE ROW LEVEL SECURITY;
-- Protects how a tenant organises its queue.
CREATE POLICY view_tenant_isolation ON view
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON view TO helpdesk_api, helpdesk_worker;

-- macro: a saved set of actions an agent applies to a ticket by hand.
CREATE TABLE macro (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  title text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  visibility text NOT NULL DEFAULT 'all' CHECK (visibility IN ('all', 'groups', 'user')),
  visibility_group_ids uuid[] NOT NULL DEFAULT '{}',
  visibility_user_id uuid,
  actions jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, visibility_user_id) REFERENCES "user" (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE macro IS 'Saved replies and actions, shared or personal. Tenant-owned (ADR 0002).';
CREATE INDEX macro_visibility_user_idx ON macro (tenant_id, visibility_user_id);
CREATE TRIGGER macro_set_updated_at BEFORE UPDATE ON macro
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE macro ENABLE ROW LEVEL SECURITY;
ALTER TABLE macro FORCE ROW LEVEL SECURITY;
-- Protects a tenant's canned replies, which often contain internal wording.
CREATE POLICY macro_tenant_isolation ON macro
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON macro TO helpdesk_api, helpdesk_worker;

-- trigger: actions that run when a ticket is created or updated and the conditions match.
CREATE TABLE trigger (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  title text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0, -- triggers run in this order
  conditions jsonb NOT NULL,
  actions jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);
COMMENT ON TABLE trigger IS 'Event-driven rules. Tenant-owned (ADR 0002).';
CREATE TRIGGER trigger_set_updated_at BEFORE UPDATE ON trigger
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE trigger ENABLE ROW LEVEL SECURITY;
ALTER TABLE trigger FORCE ROW LEVEL SECURITY;
-- Protects a tenant's business rules, and stops one tenant's rule from ever running on another's tickets.
CREATE POLICY trigger_tenant_isolation ON trigger
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON trigger TO helpdesk_api, helpdesk_worker;

-- automation: actions that run when time passes and the conditions match.
CREATE TABLE automation (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  title text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  conditions jsonb NOT NULL,
  actions jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id)
);
COMMENT ON TABLE automation IS 'Time-driven rules. Tenant-owned (ADR 0002).';
CREATE TRIGGER automation_set_updated_at BEFORE UPDATE ON automation
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE automation ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation FORCE ROW LEVEL SECURITY;
-- Protects a tenant's business rules, and stops one tenant's rule from ever running on another's tickets.
CREATE POLICY automation_tenant_isolation ON automation
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON automation TO helpdesk_api, helpdesk_worker;

-- automation_fire: remembers that an automation already fired for a ticket in a given state, so
-- it never fires twice for the same match (RUL-04). The primary key is the idempotency guard.
CREATE TABLE automation_fire (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  automation_id uuid NOT NULL,
  ticket_id uuid NOT NULL,
  matched_state_hash text NOT NULL,
  fired_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, automation_id, ticket_id, matched_state_hash),
  FOREIGN KEY (tenant_id, automation_id) REFERENCES automation (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES ticket (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE automation_fire IS 'Idempotency record of automation runs. Tenant-owned (ADR 0002).';
CREATE INDEX automation_fire_ticket_idx ON automation_fire (tenant_id, ticket_id);
ALTER TABLE automation_fire ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_fire FORCE ROW LEVEL SECURITY;
-- Protects which rules ran on which tickets.
CREATE POLICY automation_fire_tenant_isolation ON automation_fire
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON automation_fire TO helpdesk_api, helpdesk_worker;
