// The shared action list of macros, triggers and automations (PRD section 14 "actions jsonb", RUL
// section "Rule engine" action table). ARCH-02a, ADR 0008. Shape only, like rule-conditions: the
// rule engine in packages/rules (RUL-03) decides which `type` values exist and which other keys
// each one needs, and validates before saving, so the engine can add an action without a contract
// change. Free text (`subject`, `body`) may hold Liquid placeholders (RUL-06).
import { z } from 'zod';
import { Uuid } from './conventions.ts';
import { named } from './registry.ts';

/** One thing a rule does, for example `set_priority`, `add_tags` or `notify`. */
export const Action = named(
  'Action',
  z.strictObject({
    type: z
      .string()
      .min(1)
      .max(60)
      .regex(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/)
      .describe('The action name, for example set_status'),
    field: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-z][a-z0-9_]*(:[a-z0-9_-]+)?$/)
      .optional()
      .describe('A custom field as field:<key>, for set_custom_field'),
    value: z
      .union([
        z.string().max(1000),
        z.number(),
        z.boolean(),
        z.array(z.string().max(1000)).max(100),
      ])
      .nullable()
      .optional()
      .describe('The value to set, or the tags to add or remove'),
    target: z
      .string()
      .min(1)
      .max(60)
      .optional()
      .describe('Who a notification goes to, for example requester or group'),
    resource_id: Uuid.optional().describe('The agent, webhook or Slack connection the action uses'),
    subject: z.string().max(300).optional().describe('Notification subject, with placeholders'),
    body: z.string().max(10_000).optional().describe('Message, note or webhook body template'),
  }),
  'One action of a macro, trigger or automation.',
);

/** The actions of a rule, run in order. */
export const ActionList = z.array(Action).max(50);
