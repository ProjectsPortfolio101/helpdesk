// People and how they are grouped (ARCH-01a, ADR 0002). SQL source of truth: migrations/0003_identity.sql.
// Credentials, sessions and identity links are not here: the auth tables wait for ADR 0005.
import { sql } from 'drizzle-orm';
import { boolean, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId, timestamptz, updatedAt } from '../columns.ts';

/** Customer companies of one tenant. */
export const organizations = pgTable('organization', {
  tenantId: tenantId(),
  id: id(),
  name: text('name').notNull(),
  tier: text('tier'),
  tags: text('tags')
    .array()
    .notNull()
    .default(sql`'{}'`),
  notes: text('notes'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Email domains that map new end users to an organization; a domain is unique per tenant. */
export const organizationDomains = pgTable('organization_domain', {
  tenantId: tenantId(),
  /** Lower case. */
  domain: text('domain').notNull(),
  organizationId: uuid('organization_id').notNull(),
});

/** Every person of one tenant: end users, agents, admins and the owner. Table name is the reserved word "user". */
export const users = pgTable('user', {
  tenantId: tenantId(),
  id: id(),
  /** `end_user`, `agent`, `admin` or `owner`. */
  role: text('role').notNull(),
  /** Lower case; unique per tenant. Plain text, not citext (ADR 0002). */
  email: text('email'),
  name: text('name').notNull(),
  locale: text('locale'),
  timezone: text('timezone'),
  ticketScope: text('ticket_scope'),
  chatCapacity: integer('chat_capacity'),
  presence: text('presence'),
  organizationId: uuid('organization_id'),
  tags: text('tags')
    .array()
    .notNull()
    .default(sql`'{}'`),
  isVerified: boolean('is_verified').notNull().default(false),
  erasedAt: timestamptz('erased_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Agent teams. Table name is the reserved word "group". */
export const groups = pgTable('group', {
  tenantId: tenantId(),
  id: id(),
  name: text('name').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Which agent is in which group. */
export const groupMemberships = pgTable('group_membership', {
  tenantId: tenantId(),
  groupId: uuid('group_id').notNull(),
  userId: uuid('user_id').notNull(),
  createdAt: createdAt(),
});
