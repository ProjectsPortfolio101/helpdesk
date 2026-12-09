// Two-tenant seed for isolation tests (ARCH-01a). Synthetic people only (CLAUDE.md rule 7).
// It writes as the API role under RLS, exactly as the app will, so it also proves that the grants
// and WITH CHECK policies let a tenant write its own rows. Both tenants get the same people and
// the same email addresses: identical data on both sides is the hardest case for a leak test.
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { ROLES } from './roles.ts';
import { aiCallLogs, intents } from './schema/ai.ts';
import { auditEvents } from './schema/audit.ts';
import { chatSessions } from './schema/chat.ts';
import { allowBlockRules, emailDomains, suspendedEmails } from './schema/email.ts';
import {
  groupMemberships,
  groups,
  organizationDomains,
  organizations,
  users,
} from './schema/identity.ts';
import { slackConnections, webhookDeliveries, webhooks } from './schema/integrations.ts';
import {
  kbArticles,
  kbCategories,
  kbFeedback,
  kbRevisions,
  kbSections,
  kbTranslations,
} from './schema/kb.ts';
import { outboxEvents } from './schema/outbox.ts';
import { automationFires, automations, macros, triggers, views } from './schema/rules.ts';
import { holidays, schedules, slaPolicies, ticketSlaTimers } from './schema/sla.ts';
import { tenantSettings, tenants } from './schema/tenancy.ts';
import {
  attachments,
  comments,
  ticketCcs,
  ticketEvents,
  ticketFieldValues,
  ticketFields,
  ticketMetrics,
  tickets,
} from './schema/tickets.ts';
import { TENANT_TABLES } from './tables.ts';
import type { TenantTx } from './tenant.ts';

/** Returns the single row of an insert/select, or throws: a seed must never continue half-written. */
function one<T>(rows: readonly T[]): T {
  const row = rows[0];
  if (row === undefined) throw new Error('Seed expected one row and got none.');
  return row;
}

/** A fresh UUIDv7 from the database, for rows whose id is needed before the insert (storage keys). */
async function newId(tx: TenantTx): Promise<string> {
  const result = await tx.execute<{ id: string }>(sql`SELECT uuidv7() AS id`);
  return one(result.rows).id;
}

/** Inserts one tenant and at least one row in every tenant-owned table. Returns the tenant id. */
async function seedTenant(tx: TenantTx, label: 'a' | 'b'): Promise<string> {
  const tenantId = one(
    await tx
      .insert(tenants)
      .values({ subdomain: `tenant-${label}` })
      .returning({ id: tenants.id }),
  ).id;
  // From here on every statement is scoped to this tenant, as inside withTenant().
  await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`);
  const t = { tenantId };

  await tx.insert(tenantSettings).values({ ...t, name: `Tenant ${label.toUpperCase()} Ltd` });

  const organizationId = one(
    await tx
      .insert(organizations)
      .values({ ...t, name: 'Example Customer Ltd' })
      .returning({ id: organizations.id }),
  ).id;
  await tx.insert(organizationDomains).values({ ...t, domain: 'example.com', organizationId });

  const people = await tx
    .insert(users)
    .values([
      { ...t, role: 'owner', email: 'priya.owner@example.com', name: 'Priya Owner' },
      { ...t, role: 'agent', email: 'aisha.agent@example.com', name: 'Aisha Agent' },
      {
        ...t,
        role: 'end_user',
        email: 'tom.customer@example.com',
        name: 'Tom Customer',
        organizationId,
      },
    ])
    .returning({ id: users.id, role: users.role });
  const idOf = (role: string) => one(people.filter((p) => p.role === role)).id;
  const ownerId = idOf('owner');
  const agentId = idOf('agent');
  const customerId = idOf('end_user');

  const groupId = one(
    await tx
      .insert(groups)
      .values({ ...t, name: 'Support' })
      .returning({ id: groups.id }),
  ).id;
  await tx.insert(groupMemberships).values({ ...t, groupId, userId: agentId });

  // Two tickets, so numbering is exercised: each tenant must get 1 and 2 (ADR 0003).
  const seeded = await tx
    .insert(tickets)
    .values([
      {
        ...t,
        subject: 'Where is my order?',
        requesterId: customerId,
        submitterId: customerId,
        assigneeId: agentId,
        groupId,
        organizationId,
        channel: 'email',
        isDemo: true,
      },
      {
        ...t,
        subject: 'Chat about a refund',
        requesterId: customerId,
        channel: 'chat',
        isDemo: true,
      },
    ])
    .returning({ id: tickets.id, number: tickets.number });
  const numbers = seeded.map((s) => s.number).sort((a, b) => a - b);
  if (numbers[0] !== 1 || numbers[1] !== 2) {
    throw new Error(`Ticket numbers must start at 1 per tenant; got ${numbers.join(', ')}.`);
  }
  const ticketId = one(seeded.filter((s) => s.number === 1)).id;
  const chatTicketId = one(seeded.filter((s) => s.number === 2)).id;

  const commentId = one(
    await tx
      .insert(comments)
      .values({
        ...t,
        ticketId,
        authorId: customerId,
        public: true,
        bodyMd: 'My order has not arrived.',
        bodyHtml: '<p>My order has not arrived.</p>',
        channel: 'email',
      })
      .returning({ id: comments.id }),
  ).id;

  const attachmentId = await newId(tx);
  await tx.insert(attachments).values({
    ...t,
    id: attachmentId,
    commentId,
    uploaderId: customerId,
    filename: 'receipt.pdf',
    contentType: 'application/pdf',
    size: 1024,
    storageKey: `tenants/${tenantId}/attachments/${attachmentId}`,
  });

  const fieldId = one(
    await tx
      .insert(ticketFields)
      .values({ ...t, key: 'order_number', type: 'text', title: 'Order number' })
      .returning({ id: ticketFields.id }),
  ).id;
  await tx.insert(ticketFieldValues).values({ ...t, ticketId, fieldId, valueText: 'ORD-1001' });
  await tx.insert(ticketCcs).values({ ...t, ticketId, userId: ownerId });
  await tx.insert(ticketMetrics).values({ ...t, ticketId });
  // One step of history (ADR 0006): the agent opened the ticket. seq comes from the trigger.
  const [firstEvent] = await tx
    .insert(ticketEvents)
    .values({
      ...t,
      ticketId,
      source: 'agent',
      actorId: agentId,
      payload: { changes: [{ field: 'status', from: 'new', to: 'open' }] },
    })
    .returning({ seq: ticketEvents.seq });
  if (firstEvent?.seq !== 1) {
    throw new Error(`The first ticket_event must get seq 1; got ${String(firstEvent?.seq)}.`);
  }

  await tx
    .insert(chatSessions)
    .values({ ...t, ticketId: chatTicketId, visitorTokenHash: 'seed-visitor-token-hash' });

  const noConditions = { all: [], any: [] };
  await tx.insert(views).values({ ...t, title: 'Unsolved tickets', conditions: noConditions });
  await tx.insert(macros).values({ ...t, title: 'Ask for order number', actions: [] });
  await tx
    .insert(triggers)
    .values({ ...t, title: 'Notify requester', conditions: noConditions, actions: [] });
  const automationId = one(
    await tx
      .insert(automations)
      .values({ ...t, title: 'Close 96h after solved', conditions: noConditions, actions: [] })
      .returning({ id: automations.id }),
  ).id;
  await tx
    .insert(automationFires)
    .values({ ...t, automationId, ticketId, matchedStateHash: 'seed-state-hash' });

  await tx.insert(slaPolicies).values({ ...t, targets: {} });
  const scheduleId = one(
    await tx
      .insert(schedules)
      .values({ ...t, weeklyIntervals: [], timezone: 'Europe/London' })
      .returning({ id: schedules.id }),
  ).id;
  await tx
    .insert(holidays)
    .values({ ...t, scheduleId, date: '2027-01-01', name: 'New Year’s Day' });
  await tx.insert(ticketSlaTimers).values({
    ...t,
    ticketId,
    metric: 'first_reply',
    targetMinutes: 60,
    businessHours: true,
    startedAt: new Date('2026-12-09T09:00:00Z'),
  });

  const categoryId = one(
    await tx
      .insert(kbCategories)
      .values({ ...t, slug: 'orders', name: 'Orders' })
      .returning({ id: kbCategories.id }),
  ).id;
  const sectionId = one(
    await tx
      .insert(kbSections)
      .values({ ...t, categoryId, slug: 'delivery', name: 'Delivery' })
      .returning({ id: kbSections.id }),
  ).id;
  const articleId = one(
    await tx
      .insert(kbArticles)
      .values({ ...t, sectionId, authorId: agentId, slug: 'track-your-order' })
      .returning({ id: kbArticles.id }),
  ).id;
  const article = {
    locale: 'en',
    title: 'Track your order',
    bodyMd: 'Use the link in your email.',
  };
  const revisionId = one(
    await tx
      .insert(kbRevisions)
      .values({ ...t, articleId, authorId: agentId, ...article })
      .returning({ id: kbRevisions.id }),
  ).id;
  await tx
    .insert(kbTranslations)
    .values({ ...t, articleId, publishedRevisionId: revisionId, ...article });
  await tx.insert(kbFeedback).values({ ...t, articleId, locale: 'en', helpful: true });

  const webhookId = one(
    await tx
      .insert(webhooks)
      .values({
        ...t,
        url: 'https://hooks.example.com/helpdesk',
        events: ['ticket.created'],
        secretEnc: 'seed-ciphertext-placeholder',
      })
      .returning({ id: webhooks.id }),
  ).id;
  // The outbox event the delivery belongs to (ADR 0006): thin payload, ids only.
  const eventId = one(
    await tx
      .insert(outboxEvents)
      .values({ ...t, type: 'ticket.created', payload: { ticket_id: ticketId } })
      .returning({ id: outboxEvents.id }),
  ).id;
  await tx.insert(webhookDeliveries).values({ ...t, webhookId, eventId });
  await tx.insert(slackConnections).values({ ...t, channel: '#support' });

  await tx.insert(emailDomains).values({ ...t, domain: 'example.com' });
  await tx.insert(allowBlockRules).values({ ...t, list: 'allow', entry: 'example.com' });
  const suspendedId = await newId(tx);
  await tx.insert(suspendedEmails).values({
    ...t,
    id: suspendedId,
    fromAddress: 'sam.sender@example.com',
    subject: 'Hello',
    reason: 'Not allowed',
    rawStorageKey: `tenants/${tenantId}/inbound-email/${suspendedId}`,
  });

  await tx
    .insert(aiCallLogs)
    .values({ ...t, ticketId, feature: 'draft', model: 'seed-model', templateVersion: 'v1' });
  await tx.insert(intents).values({ ...t, key: 'refund_request', title: 'Refund request' });

  // One audit entry (ADR 0007): the owner created the webhook. Configuration only, kept by the
  // per-action allowlist: the URL's origin (scheme and host), never the full URL, because a path or
  // query can carry a secret; never the signing secret. The IP is from the RFC 5737 range.
  await tx.insert(auditEvents).values({
    ...t,
    area: 'settings',
    action: 'webhook.created',
    actorType: 'user',
    actorId: ownerId,
    targetType: 'webhook',
    targetId: webhookId,
    after: { url_origin: 'https://hooks.example.com', events: ['ticket.created'], active: true },
    ip: '192.0.2.10',
    userAgent: 'Mozilla/5.0 (seed)',
  });

  return tenantId;
}

/**
 * Seeds tenants A and B into a migrated database and returns their ids.
 * Guarantees at least one row per tenant in every table of `TENANT_TABLES`, and checks it before
 * returning, so a leak test can never pass because a table is empty. Call once per database.
 *
 * @param connectionString a connection allowed to `SET ROLE` to the API role (in tests, the
 * container superuser). The rows themselves are written as `ROLES.api` under RLS.
 * @throws if any tenant-owned table ends up without a row for either tenant.
 */
export async function seedTwoTenants(
  connectionString: string,
): Promise<{ tenantA: string; tenantB: string }> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const db = drizzle({ client });
    const seedAs = (label: 'a' | 'b') =>
      db.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL ROLE ${sql.identifier(ROLES.api)}`);
        return seedTenant(tx, label);
      });
    const tenantA = await seedAs('a');
    const tenantB = await seedAs('b');

    // Self-check under each tenant's own context, so it holds whatever role the connection has.
    for (const tenantId of [tenantA, tenantB]) {
      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`);
        for (const table of TENANT_TABLES) {
          const result = await tx.execute<{ found: boolean }>(
            sql`SELECT EXISTS (SELECT 1 FROM ${sql.identifier(table)} WHERE tenant_id = ${tenantId}) AS found`,
          );
          if (!one(result.rows).found) {
            throw new Error(`Seed left ${table} without a row for tenant ${tenantId}; add one.`);
          }
        }
      });
    }
    return { tenantA, tenantB };
  } finally {
    await client.end();
  }
}
