// The shared condition list of views, triggers, automations and macros (PRD section 14 "conditions
// jsonb", RUL section "Rule engine"). ARCH-02a, ADR 0008. Shape only: the wire format of ALL and ANY
// lists. Which fields and operators are valid together (the families in the PRD condition table) is
// decided by the rule engine in packages/rules (RUL-01), which validates before saving; this file
// does not list them, so the engine can add a condition without a contract change. This is the
// file ADR 0008 section 8 names for RUL-01, which may tighten it; action JSON goes in
// rule-actions.schema.ts (batch 2).
import { z } from 'zod';
import { named } from './registry.ts';

/** A condition's subject: a ticket property such as `status`, or `field:<key>` for a custom field. */
const ConditionField = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z][a-z0-9_]*(:[a-z0-9_-]+)?$/);

/** An operator such as `is`, `is_not`, `less_than` or `contains_words`. */
const ConditionOperator = z
  .string()
  .min(1)
  .max(60)
  .regex(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);

/** One test on a ticket. `value` is absent for operators such as `present`. */
export const Condition = named(
  'Condition',
  z.strictObject({
    field: ConditionField,
    operator: ConditionOperator,
    value: z
      .union([
        z.string().max(1000),
        z.number(),
        z.boolean(),
        z.array(z.string().max(1000)).max(100),
      ])
      .nullable()
      .optional(),
  }),
  'One test on a ticket, for example status is open.',
);

/** Every condition in `all` must be true; at least one in `any` must be true, and `any` is ignored when empty. */
export const ConditionSet = named(
  'ConditionSet',
  z.strictObject({
    all: z.array(Condition).max(50),
    any: z.array(Condition).max(50).optional(),
  }),
  'An ALL list and an ANY list of conditions.',
);
