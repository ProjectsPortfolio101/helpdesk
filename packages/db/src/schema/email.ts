// Email configuration and quarantine (ARCH-01a, ADR 0002 and 0004). SQL source of truth: migrations/0010_email.sql.
import { pgTable, text } from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId, timestamptz, updatedAt } from '../columns.ts';

/** A sending domain a tenant has set up. EML-03 adds further columns. */
export const emailDomains = pgTable('email_domain', {
  tenantId: tenantId(),
  id: id(),
  /** Lower case; unique per tenant. */
  domain: text('domain').notNull(),
  verifiedAt: timestamptz('verified_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** An address or a domain a tenant always accepts or always rejects. */
export const allowBlockRules = pgTable('allow_block_rule', {
  tenantId: tenantId(),
  id: id(),
  /** `allow` or `block`. */
  list: text('list').notNull(),
  /** Lower case: a domain (acme.com) or a full email address. */
  entry: text('entry').notNull(),
  createdAt: createdAt(),
});

/** An inbound email held back instead of becoming a ticket. Kept 14 days. */
export const suspendedEmails = pgTable('suspended_email', {
  tenantId: tenantId(),
  id: id(),
  /** The PRD's "from"; renamed because FROM is a reserved word. */
  fromAddress: text('from_address').notNull(),
  subject: text('subject'),
  reason: text('reason').notNull(),
  /** Exactly `tenants/<tenant_id>/inbound-email/<uuid>`; a CHECK constraint enforces it (ADR 0004). */
  rawStorageKey: text('raw_storage_key').notNull(),
  createdAt: createdAt(),
});
