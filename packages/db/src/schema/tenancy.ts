// Tenancy tables (ARCH-01a, ADR 0002). SQL source of truth: migrations/0002_tenancy.sql.
import { sql } from 'drizzle-orm';
import { bigint, boolean, integer, pgTable, text } from 'drizzle-orm/pg-core';
import { createdAt, id, tenantId, updatedAt } from '../columns.ts';

/** Registry of workspaces. The only GLOBAL data table: no tenant_id, no RLS, nothing private. */
export const tenants = pgTable('tenant', {
  id: id(),
  subdomain: text('subdomain').notNull(),
  region: text('region').notNull().default('eu'),
  createdAt: createdAt(),
});

/** Everything the owner configures, 1:1 with a tenant. Tenant-owned. */
export const tenantSettings = pgTable('tenant_settings', {
  tenantId: tenantId(),
  name: text('name').notNull(),
  timezone: text('timezone').notNull().default('UTC'),
  defaultLocale: text('default_locale').notNull().default('en'),
  locales: text('locales')
    .array()
    .notNull()
    .default(sql`ARRAY['en']`),
  /** `open`, `restricted` or `closed` (TEN-05). */
  accessMode: text('access_mode').notNull().default('open'),
  aiEnabled: boolean('ai_enabled').notNull().default(false),
  aiTokenBudget: bigint('ai_token_budget', { mode: 'number' }),
  retentionMonths: integer('retention_months'),
  widgetSecretHash: text('widget_secret_hash'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
