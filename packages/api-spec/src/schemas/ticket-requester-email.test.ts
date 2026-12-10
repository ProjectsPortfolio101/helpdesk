/**
 * @ARCH-02a Security review round 2, N2: `CreateTicketRequest.requester.email` has a maximum of
 * 254 characters (every string in the contract has a maximum, ADR 0008 section 15).
 */
import { describe, expect, it } from 'vitest';
import { operations } from '@helpdesk/api-spec/operations';
import { guardCommittedFiles } from '../__fixtures__/committed-files-guard.fixture.ts';

guardCommittedFiles();

/** An address of exactly `length` characters: a run of `a`, then `@example.com`. */
function emailOfLength(length: number): string {
  const domain = '@example.com';
  return `${'a'.repeat(length - domain.length)}${domain}`;
}

describe('@ARCH-02a N2 requester.email length', () => {
  const createTicket = (operations as ReadonlyArray<{ operationId: string }>).find(
    (o) => o.operationId === 'createTicket',
  ) as unknown as { body: { safeParse(value: unknown): { success: boolean } } };

  const ticket = (email: string) => ({
    subject: 'Help',
    requester: { email },
    comment: { body_md: 'Hello' },
  });

  it('@ARCH-02a @unit a 254-character requester email passes', () => {
    expect(emailOfLength(254)).toHaveLength(254);
    expect(createTicket.body.safeParse(ticket(emailOfLength(254))).success).toBe(true);
  });

  it('@ARCH-02a @unit a 255-character requester email is refused', () => {
    expect(emailOfLength(255)).toHaveLength(255);
    expect(createTicket.body.safeParse(ticket(emailOfLength(255))).success).toBe(false);
  });
});
