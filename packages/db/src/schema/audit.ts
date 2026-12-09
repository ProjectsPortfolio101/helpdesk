// Audit log (ARCH-01b, ADR 0007). SQL source of truth: migrations/0014_audit.sql.
import { sql } from 'drizzle-orm';
import { inet, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId } from '../columns.ts';

/**
 * Append-only audit log of one workspace, kept 400 days (PRV-04). The app roles may only SELECT
 * and INSERT; write it through `recordAuditEvent` in packages/services, never directly.
 * A person is always an id: never a secret, token, name, email address or message text here.
 */
export const auditEvents = pgTable('audit_event', {
  /** Defaults to `app.tenant_id`, so helpers may omit it; RLS still refuses a wrong value. */
  tenantId: tenantId().default(sql`nullif(current_setting('app.tenant_id', true), '')::uuid`),
  id: id(),
  /** `sign_in`, `team`, `rules`, `settings` or `data`. */
  area: text('area').notNull(),
  /** `thing.verb`, for example `session.created`. */
  action: text('action').notNull(),
  /** `user`, `system` (a worker job) or `anonymous` (nobody signed in). */
  actorType: text('actor_type').notNull(),
  /** Set exactly when `actorType` is `user`. No foreign key on purpose. */
  actorId: uuid('actor_id'),
  targetType: text('target_type'),
  targetId: uuid('target_id'),
  before: jsonb('before'),
  after: jsonb('after'),
  details: jsonb('details')
    .notNull()
    .default(sql`'{}'`),
  /** Personal data: blanked after 30 days by the PRV-04 purge. */
  ip: inet('ip'),
  /** HMAC-SHA-256 hex of tenant id and address; kept for the row's life. */
  ipHash: text('ip_hash'),
  /** At most 512 characters. */
  userAgent: text('user_agent'),
  /** Always the insert time: the `audit_event_stamp` trigger overwrites any supplied value. */
  createdAt: createdAt(),
});
