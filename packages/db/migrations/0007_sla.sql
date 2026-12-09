-- Migration 0007_sla (ARCH-01a, ADR 0002).
-- Phase: expand. Reversible: yes, 0007_sla.down.sql (drops the tables; their data is lost).
--
-- SLA policy, business hours and per-ticket timers (SLA-01 to SLA-03, ADM-05).
-- The MVP has one policy and one schedule per tenant, enforced by UNIQUE (tenant_id). When V1
-- allows several, dropping that constraint is the whole schema change.
-- Every policy below is the ADR 0002 rule: only rows of the tenant in app.tenant_id; unset or ''
-- matches no row.

-- sla_policy: the response and resolution targets a tenant promises, by priority.
CREATE TABLE sla_policy (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  targets jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CONSTRAINT sla_policy_one_per_tenant UNIQUE (tenant_id)
);
COMMENT ON TABLE sla_policy IS 'SLA targets; one per tenant in the MVP. Tenant-owned (ADR 0002).';
CREATE TRIGGER sla_policy_set_updated_at BEFORE UPDATE ON sla_policy
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE sla_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE sla_policy FORCE ROW LEVEL SECURITY;
-- Protects the service levels a tenant has agreed with its customers.
CREATE POLICY sla_policy_tenant_isolation ON sla_policy
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON sla_policy TO helpdesk_api, helpdesk_worker;

-- schedule: business hours, as weekly intervals in the schedule's own timezone.
CREATE TABLE schedule (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  weekly_intervals jsonb NOT NULL,
  timezone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  CONSTRAINT schedule_one_per_tenant UNIQUE (tenant_id)
);
COMMENT ON TABLE schedule IS 'Business hours; one per tenant in the MVP. Tenant-owned (ADR 0002).';
CREATE TRIGGER schedule_set_updated_at BEFORE UPDATE ON schedule
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
ALTER TABLE schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule FORCE ROW LEVEL SECURITY;
-- Protects a tenant's opening hours configuration.
CREATE POLICY schedule_tenant_isolation ON schedule
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON schedule TO helpdesk_api, helpdesk_worker;

-- holiday: a day the schedule is closed.
CREATE TABLE holiday (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  schedule_id uuid NOT NULL,
  date date NOT NULL,
  name text NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, schedule_id, date),
  FOREIGN KEY (tenant_id, schedule_id) REFERENCES schedule (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE holiday IS 'Closed days of a schedule. Tenant-owned (ADR 0002).';
ALTER TABLE holiday ENABLE ROW LEVEL SECURITY;
ALTER TABLE holiday FORCE ROW LEVEL SECURITY;
-- Protects a tenant's holiday calendar.
CREATE POLICY holiday_tenant_isolation ON holiday
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON holiday TO helpdesk_api, helpdesk_worker;

-- ticket_sla_timer: one running or finished SLA clock for one metric of one ticket.
CREATE TABLE ticket_sla_timer (
  tenant_id uuid NOT NULL REFERENCES tenant (id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT uuidv7(),
  ticket_id uuid NOT NULL,
  metric text NOT NULL, -- first reply, next reply or resolution (SLA-01)
  target_minutes integer NOT NULL,
  business_hours boolean NOT NULL,
  started_at timestamptz NOT NULL,
  paused_intervals jsonb NOT NULL DEFAULT '[]',
  due_at timestamptz,
  fulfilled_at timestamptz,
  breached_at timestamptz,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES ticket (tenant_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE ticket_sla_timer IS 'SLA clocks per ticket and metric. Tenant-owned (ADR 0002).';
CREATE INDEX ticket_sla_timer_ticket_idx ON ticket_sla_timer (tenant_id, ticket_id);
-- The SLA tick asks "which running timers are due?"; this index holds only running timers.
CREATE INDEX ticket_sla_timer_due_idx ON ticket_sla_timer (tenant_id, due_at)
  WHERE fulfilled_at IS NULL AND breached_at IS NULL;
ALTER TABLE ticket_sla_timer ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_sla_timer FORCE ROW LEVEL SECURITY;
-- Protects which of a tenant's tickets met or missed their targets.
CREATE POLICY ticket_sla_timer_tenant_isolation ON ticket_sla_timer
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON ticket_sla_timer TO helpdesk_api, helpdesk_worker;
