/**
 * Integration tests for the auth spike (ARCH-02c): per-tenant customer accounts, agent TOTP sign-in,
 * and Google linking that needs a signed-in session. Each test also asserts the positive case so it
 * cannot pass vacuously. Runs against the harness in ./harness.ts (Postgres 18 via Testcontainers).
 * The spike is removed before merge; the ADR records this output.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startSpike, type Spike } from './harness.js';

/** Synthetic test-only password, generated per run so no credential-like literal is committed. */
const PASSWORD = `pw-${randomUUID()}`;

/** Synthetic, unique address per call so tests never share state (CLAUDE.md rule 7). */
const uniqueEmail = (label: string): string => `${label}-${randomUUID()}@example.com`;

let spike: Spike;

beforeAll(async () => {
  spike = await startSpike();
}, 180_000);

afterAll(async () => {
  await spike?.stop();
}, 60_000);

describe('@ARCH-02c Auth spike proves per-tenant customer accounts', () => {
  it('@ARCH-02c same email in tenant A and B gives two accounts, and neither session reaches the other under RLS', async () => {
    const email = uniqueEmail('shared');

    const a = await spike.signUpCustomer('A', email, PASSWORD);
    const b = await spike.signUpCustomer('B', email, PASSWORD);

    // Two separate accounts and two separate sessions.
    expect(a.userId).not.toBe(b.userId);
    expect(a.sessionToken).not.toBe(b.sessionToken);

    // Positive case: each customer reads their own row, with their own tenant's email.
    const ownA = await spike.readCustomerAs(a.sessionToken, a.userId);
    const ownB = await spike.readCustomerAs(b.sessionToken, b.userId);
    expect(ownA).not.toBeNull();
    expect(ownB).not.toBeNull();
    expect(ownA?.['email']).toBe(email);
    expect(ownB?.['email']).toBe(email);

    // Negative case: the other tenant's row (same email) is invisible, in both directions.
    expect(await spike.readCustomerAs(b.sessionToken, a.userId)).toBeNull();
    expect(await spike.readCustomerAs(a.sessionToken, b.userId)).toBeNull();

    // Writes across tenants change nothing...
    expect(await spike.updateCustomerAs(b.sessionToken, a.userId, { name: 'Intruder B' })).toBe(0);
    expect(await spike.updateCustomerAs(a.sessionToken, b.userId, { name: 'Intruder A' })).toBe(0);

    // ...and the positive case: writing to one's own row changes exactly one row.
    expect(await spike.updateCustomerAs(a.sessionToken, a.userId, { name: 'Alice A' })).toBe(1);
    expect(await spike.updateCustomerAs(b.sessionToken, b.userId, { name: 'Bob B' })).toBe(1);

    // Final state proves the rejected writes really changed nothing and the accepted ones landed.
    expect((await spike.readCustomerAs(a.sessionToken, a.userId))?.['name']).toBe('Alice A');
    expect((await spike.readCustomerAs(b.sessionToken, b.userId))?.['name']).toBe('Bob B');
  });
});

describe('@ARCH-02c Agent sign-in with TOTP', () => {
  it('@ARCH-02c a valid password and TOTP code creates a session for the agent organisation only', async () => {
    const email = uniqueEmail('agent');
    const agent = await spike.createAgent('A', email, PASSWORD);
    const customerB = await spike.signUpCustomer('B', uniqueEmail('cust-b'), PASSWORD);

    // Positive case: valid password and current code.
    const ok = await spike.signInAgent('A', email, PASSWORD, spike.totpNow(agent.userId));
    expect('error' in ok).toBe(false);
    if ('error' in ok) throw new Error(`sign-in failed: ${ok.error}`);
    expect(ok.sessionToken).toBeTruthy();
    expect(ok.organisationId).toBe(spike.organisationId('A'));
    expect(ok.organisationId).not.toBe(spike.organisationId('B'));

    // The session works against tenant B's data not at all: it reads nothing there.
    expect(await spike.readCustomerAs(ok.sessionToken, customerB.userId)).toBeNull();
    expect(await spike.updateCustomerAs(ok.sessionToken, customerB.userId, { name: 'Nope' })).toBe(
      0,
    );

    // The agent has no membership in tenant B, so signing in there is refused.
    const wrongTenant = await spike.signInAgent('B', email, PASSWORD, spike.totpNow(agent.userId));
    expect(wrongTenant).toHaveProperty('error');
  });

  it('@ARCH-02c a wrong TOTP code or wrong password creates no session', async () => {
    const email = uniqueEmail('agent-bad');
    const agent = await spike.createAgent('A', email, PASSWORD);
    const valid = spike.totpNow(agent.userId);
    const invalid = valid === '000000' ? '111111' : '000000';

    expect(await spike.signInAgent('A', email, PASSWORD, invalid)).toHaveProperty('error');
    expect(await spike.signInAgent('A', email, 'not-the-password', valid)).toHaveProperty('error');

    // Positive control: the same agent can sign in with correct credentials, so the errors above
    // are caused by the bad input and not by a broken agent.
    const ok = await spike.signInAgent('A', email, PASSWORD, valid);
    expect(ok).toHaveProperty('sessionToken');
  });
});

describe('@ARCH-02c Linking a Google account needs a signed-in session', () => {
  it('@ARCH-02c a Google callback without a session links nothing, even when the email matches', async () => {
    const email = uniqueEmail('gsignin');
    const subject = `google-sub-${randomUUID()}`;
    const customer = await spike.signUpCustomer('A', email, PASSWORD);

    // Negative case: matching email, no session. No link, by email match or otherwise.
    const anonymous = await spike.googleCallback({ subject, email });
    expect(anonymous.linked).toBe(false);
    expect(await spike.linkedAccounts(customer.userId)).toEqual([]);

    // A callback carrying a garbage session token is the same as no session.
    const forged = await spike.googleCallback({ subject, email, sessionToken: 'not-a-real-token' });
    expect(forged.linked).toBe(false);
    expect(await spike.linkedAccounts(customer.userId)).toEqual([]);

    // Positive case: the same callback with the customer's own session links by provider subject.
    const signedIn = await spike.googleCallback({
      subject,
      email,
      sessionToken: customer.sessionToken,
    });
    expect(signedIn.linked).toBe(true);
    expect(await spike.linkedAccounts(customer.userId)).toEqual([{ provider: 'google', subject }]);
  });

  it('@ARCH-02c a link is keyed on the session user, not on the email in the callback', async () => {
    const victimEmail = uniqueEmail('victim');
    const attackerEmail = uniqueEmail('attacker');
    const subject = `google-sub-${randomUUID()}`;
    const victim = await spike.signUpCustomer('A', victimEmail, PASSWORD);
    const attacker = await spike.signUpCustomer('A', attackerEmail, PASSWORD);

    // The attacker is signed in but presents the victim's email in the callback.
    const result = await spike.googleCallback({
      subject,
      email: victimEmail,
      sessionToken: attacker.sessionToken,
    });

    // Positive: the link lands on the signed-in user (the attacker's own account).
    expect(result.linked).toBe(true);
    expect(await spike.linkedAccounts(attacker.userId)).toEqual([{ provider: 'google', subject }]);
    // Negative: the email match did not attach it to the victim.
    expect(await spike.linkedAccounts(victim.userId)).toEqual([]);
  });
});
