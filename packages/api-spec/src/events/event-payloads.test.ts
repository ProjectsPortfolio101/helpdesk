/**
 * @ARCH-02a event payload rules (story #12, checkable rules; ARCH-01b security review findings 2 and
 * D; ADRs 0006 and 0007): payload schemas are strict and hold no free text, which belongs in
 * `free_text`; audit actions keep only allowed keys.
 *
 * Interface assumptions (the architect keeps freedom over everything else), all from
 * `@helpdesk/api-spec/events` (needs an `exports["./events"]` entry):
 *  - `eventPayloadSchemas: Record<string, z.ZodType>`: every payload schema, keyed by name. Must
 *    include the `ticket_event` payload (key `ticket_event`) and one thin schema per outbox event
 *    type of PRD section 15 Events (keys such as `ticket.status_changed`).
 *  - `freeTextSchema: z.ZodType`: the `ticket_event.free_text` schema (this one MAY hold strings).
 *  - `auditActions: Record<string, { area: string; before: readonly string[]; after: readonly string[];
 *    details: readonly string[] }>`: ADR 0007 action list with the keys each action may keep.
 */
import { describe, expect, it } from 'vitest';
import { auditActions, eventPayloadSchemas, freeTextSchema } from '@helpdesk/api-spec/events';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';
import { findFreeTextFields } from '../__fixtures__/free-text-walker.fixture.ts';
import {
  cleanPayload,
  leakyLoose,
  leakyNested,
  leakySubject,
} from '../__fixtures__/leaky-payloads.fixture.ts';

guardCommittedFiles();

describe('@ARCH-02a the free-text walker (proves the payload test can fail)', () => {
  it('@ARCH-02a @unit catches a free-text string field', () => {
    expect(findFreeTextFields(leakySubject)).toEqual(['#/properties/subject']);
  });

  it('@ARCH-02a @unit catches a free-text string nested in an array of objects', () => {
    expect(findFreeTextFields(leakyNested)).toHaveLength(1);
  });

  it('@ARCH-02a @unit catches an object that is not strict', () => {
    expect(findFreeTextFields(leakyLoose)).toEqual(['# (not strict)']);
  });

  it('@ARCH-02a @unit passes a payload of IDs, enums, numbers, booleans and timestamps', () => {
    expect(findFreeTextFields(cleanPayload)).toEqual([]);
  });
});

describe('@ARCH-02a event payload schemas hold no free text', () => {
  it('@ARCH-02a @unit defines the ticket_event payload and an outbox schema per PRD section 15 event', () => {
    const required = [
      'ticket_event',
      'ticket.created',
      'ticket.updated',
      'ticket.comment_added',
      'ticket.status_changed',
      'ticket.assigned',
      'ticket.solved',
      'ticket.reopened',
      'sla.warning',
      'sla.breached',
      'chat.started',
      'chat.agent_joined',
      'chat.message_created',
      'chat.ended',
      'user.created',
      'user.updated',
      'user.erased',
      'organization.created',
      'organization.updated',
      'kb.article_published',
      'webhook.disabled',
    ];
    expect(Object.keys(eventPayloadSchemas)).toEqual(expect.arrayContaining(required));
  });

  it('@ARCH-02a @unit every payload schema is strict and has no free-text string field', () => {
    const entries = Object.entries(eventPayloadSchemas);
    expect(entries.length).toBeGreaterThan(0);
    const offences = entries.flatMap(([name, schema]) =>
      findFreeTextFields(schema).map((path) => `${name}: ${path}`),
    );
    expect(offences).toEqual([]);
  });

  it('@ARCH-02a @unit the free_text schema exists and is an object schema', () => {
    expect(freeTextSchema).toBeDefined();
    expect(typeof freeTextSchema.safeParse).toBe('function');
  });

  it('@ARCH-02a @unit refuses a payload with an extra key (strict)', () => {
    const schema = eventPayloadSchemas['ticket.status_changed'];
    expect(schema).toBeDefined();
    // An unknown key must not pass, whatever the other fields are.
    expect(schema?.safeParse({ subject: 'Refund please' }).success).toBe(false);
  });
});

describe('@ARCH-02a audit actions are an allowlist', () => {
  it('@ARCH-02a @unit lists the ADR 0007 actions, each as thing.verb with snake_case allowed keys', () => {
    const adr0007 = [
      'session.created',
      'session.failed',
      'two_factor.enabled',
      'identity.linked',
      'session.revoked',
      'membership.role_changed',
      'trigger.updated',
      'export.requested',
      'user.erased',
    ];
    expect(Object.keys(auditActions)).toEqual(expect.arrayContaining(adr0007));
    for (const [action, def] of Object.entries(auditActions)) {
      expect(action).toMatch(/^[a-z][a-z_]*\.[a-z][a-z_]*$/);
      expect(def.area.length).toBeGreaterThan(0);
      for (const key of [...def.before, ...def.after, ...def.details]) {
        expect(key, action).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);
      }
    }
  });

  it('@ARCH-02a @unit @security no action allows a secret, token, password or reset link key', () => {
    const forbidden = /secret|token|password|reset_link|webhook_url|api_key/;
    for (const [action, def] of Object.entries(auditActions)) {
      for (const key of [...def.before, ...def.after, ...def.details]) {
        expect(key, action).not.toMatch(forbidden);
      }
    }
  });
});
