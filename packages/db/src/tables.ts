// The list of every table in the public schema, split by who owns its rows (ARCH-01a, ADR 0002).
// A new table must be added to exactly one list: tables.integration.test.ts compares both lists
// with the database, and the RLS lint and the leak test run over TENANT_TABLES.

/**
 * Tables whose rows belong to one tenant. Each has `tenant_id uuid NOT NULL`, row-level security
 * enabled and forced, and the tenant-isolation policy from ADR 0002.
 * Order: parents before children, so seeds can insert in this order.
 */
export const TENANT_TABLES: readonly string[] = [
  // tenancy
  'tenant_settings',
  // identity
  'organization',
  'organization_domain',
  'user',
  'group',
  'group_membership',
  // tickets
  'ticket_counter',
  'ticket',
  'comment',
  'attachment',
  'ticket_field',
  'ticket_field_value',
  'ticket_cc',
  'ticket_metrics',
  'ticket_event', // append-only (ADR 0006)
  // chat
  'chat_session',
  // rules
  'view',
  'macro',
  'trigger',
  'automation',
  'automation_fire',
  // sla
  'sla_policy',
  'schedule',
  'holiday',
  'ticket_sla_timer',
  // kb
  'kb_category',
  'kb_section',
  'kb_article',
  'kb_revision',
  'kb_translation',
  'kb_feedback',
  // outbox (before integrations: webhook_delivery references outbox_event)
  'outbox_event',
  // integrations
  'webhook',
  'webhook_delivery',
  'slack_connection',
  // email
  'email_domain',
  'allow_block_rule',
  'suspended_email',
  // ai
  'ai_call_log',
  'intent',
  // audit
  'audit_event', // append-only (ADR 0007)
];

/**
 * Tenant tables the app roles may only SELECT and INSERT (ADR 0006 and 0007). UPDATE, DELETE and
 * TRUNCATE on them raise 42501: append-only.integration.test.ts checks the grants, and the leak
 * test accepts 42501 as a refusal for these tables only. Every entry is also in TENANT_TABLES.
 */
export const APPEND_ONLY_TABLES: readonly string[] = ['ticket_event', 'audit_event'];

/** Tables with no tenant_id and no RLS. Each needs a one-line reason a reviewer can challenge. */
export const GLOBAL_TABLES: readonly { name: string; reason: string }[] = [
  {
    name: 'tenant',
    reason:
      'Registry of workspaces (id, subdomain, region): read to resolve a host to a tenant before any tenant context exists; holds no settings and no personal data.',
  },
  {
    name: 'schema_migration',
    reason:
      'Bookkeeping of applied migrations, written only by the migrator; the app roles have no privilege on it.',
  },
];
