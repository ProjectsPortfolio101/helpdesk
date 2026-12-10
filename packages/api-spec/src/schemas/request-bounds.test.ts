/**
 * @ARCH-02a Request schemas are bounded and event sources follow ADR 0006 (story #12, code review
 * finding 5, ADR 0006 `end_user`): a custom-field array holds at most 100 items of at most 255
 * characters (the same bound as the event payload's free text), and `EventSource` accepts
 * `end_user` but not `admin`.
 */
import { describe, expect, it } from 'vitest';
import { EventSource } from '@helpdesk/api-spec/schemas/ticket-events.schema';
import { TicketCustomFieldInput } from '@helpdesk/api-spec/schemas/tickets.schema';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

const FIELD_ID = '3f2b8c1e-5d4a-4e6b-9a7c-1d2e3f4a5b6c';
const parse = (value: unknown): boolean =>
  TicketCustomFieldInput.safeParse({ id: FIELD_ID, value }).success;

describe('@ARCH-02a TicketCustomFieldInput.value is bounded', () => {
  it('@ARCH-02a @unit accepts a list of 100 items of 255 characters', () => {
    expect(parse(Array.from({ length: 100 }, () => 'a'.repeat(255)))).toBe(true);
  });

  it('@ARCH-02a @unit refuses a list longer than 100 items', () => {
    expect(parse(Array.from({ length: 101 }, () => 'a'))).toBe(false);
  });

  it('@ARCH-02a @unit refuses a list item longer than 255 characters', () => {
    expect(parse(['a'.repeat(256)])).toBe(false);
  });

  it('@ARCH-02a @unit still accepts a text up to 10 000 characters, a number, a boolean and null', () => {
    expect(parse('a'.repeat(10_000))).toBe(true);
    expect(parse(42)).toBe(true);
    expect(parse(false)).toBe(true);
    expect(parse(null)).toBe(true);
  });
});

describe('@ARCH-02a EventSource follows ADR 0006', () => {
  it.each(['agent', 'end_user', 'ai', 'api', 'system'])('@ARCH-02a @unit accepts %s', (source) => {
    expect(EventSource.safeParse(source).success).toBe(true);
  });

  it('@ARCH-02a @unit accepts a rule, automation or macro source with an ID', () => {
    const id = '3f2b8c1e-5d4a-4e6b-9a7c-1d2e3f4a5b6c';
    for (const source of [`rule:trigger:${id}`, `automation:${id}`, `macro:${id}`]) {
      expect(EventSource.safeParse(source).success, source).toBe(true);
    }
  });

  it.each(['admin', 'owner', 'customer', 'macro:', 'rule:trigger'])(
    '@ARCH-02a @unit refuses %s (there is no such source)',
    (source) => {
      expect(EventSource.safeParse(source).success).toBe(false);
    },
  );
});
