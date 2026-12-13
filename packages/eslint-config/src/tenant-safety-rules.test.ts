// INFRA-03 checkable rule: three tenant-safety lint rules, each failing on its own fixture (moved here
// from TEN-02). They protect ADR 0002: app.tenant_id is set per transaction only, the connection never
// changes role, and no SQL text is built from input.
//
// Rule ids are fixed by this file: helpdesk/no-session-set-config, helpdesk/no-set-role,
// helpdesk/no-sql-raw. The rules apply to application code; test files, __fixtures__ folders and
// packages/testing may switch role, because the leak tests act as the app role on purpose.
import { describe, expect, it } from 'vitest';
import { errorRuleIds, lintAs, readFixture } from '../fixtures/lint-text.fixture';

const SESSION_SET_CONFIG = 'helpdesk/no-session-set-config';
const SET_ROLE = 'helpdesk/no-set-role';
const SQL_RAW = 'helpdesk/no-sql-raw';

/** App-code path used when the location does not matter to the rule. */
const APP_FILE = 'packages/services/src/ticket/ticket.repository.ts';

/** Wraps SQL text as a string passed to a client, a tagged template, or both, so each form is covered. */
const asQuery = (sql: string): string => `client.query(\`${sql}\`);\n`;
const asSqlTag = (sql: string): string => `export const q = sql\`${sql}\`;\n`;

describe('@INFRA-03 Tenant-safety lint rules', () => {
  describe('no session-level set_config', () => {
    it('@unit the fixture with set_config(..., false) fails with helpdesk/no-session-set-config', async () => {
      const messages = await lintAs(APP_FILE, readFixture('session-set-config'));

      expect(errorRuleIds(messages)).toContain(SESSION_SET_CONFIG);
    });

    it('@unit the fixture with a bare SET app.tenant_id fails with helpdesk/no-session-set-config', async () => {
      const messages = await lintAs(APP_FILE, readFixture('session-set-statement'));

      expect(errorRuleIds(messages)).toContain(SESSION_SET_CONFIG);
    });

    it.each([
      ['false in a sql tag', asSqlTag("SELECT set_config('app.tenant_id', ${id}, false)")],
      ['false in a query string', asQuery("SELECT set_config('app.tenant_id', $1, false)")],
      ['FALSE in upper case', asQuery("SELECT SET_CONFIG('app.tenant_id', $1, FALSE)")],
      ['no spaces', asQuery("SELECT set_config('app.tenant_id',$1,false)")],
      ['across lines', asQuery("SELECT set_config(\n  'app.tenant_id',\n  $1,\n  false\n)")],
      [
        'a parameter instead of the literal true',
        asQuery("SELECT set_config('app.tenant_id', $1, $2)"),
      ],
      [
        'an interpolation instead of the literal true',
        asSqlTag("SELECT set_config('app.tenant_id', ${id}, ${isLocal})"),
      ],
      [
        'another setting, still session level',
        asQuery("SELECT set_config('row_security', 'off', false)"),
      ],
      ['SET with =', asQuery('SET app.tenant_id = $1')],
      ['SET with TO', asQuery("SET app.tenant_id TO 'x'")],
      ['SET SESSION with =', asQuery('SET SESSION app.tenant_id = $1')],
      ['SET SESSION with TO', asQuery("SET SESSION app.tenant_id TO 'x'")],
      ['SET in lower case', asQuery('set app.tenant_id = $1')],
      ['SET SESSION in mixed case', asQuery("Set Session APP.TENANT_ID To 'x'")],
      ['SET across lines', asQuery('SET\n  SESSION\n  app.tenant_id\n  =\n  $1')],
      ['SET in a sql tag with an interpolation', asSqlTag('SET app.tenant_id = ${tenantId}')],
      ['SET in a plain string literal', "client.query('SET app.tenant_id = 1');\n"],
    ])('@unit session-level app.tenant_id is refused: %s', async (_label, source) => {
      const messages = await lintAs(APP_FILE, source);

      expect(errorRuleIds(messages)).toContain(SESSION_SET_CONFIG);
    });

    it.each([
      ['true in a sql tag', asSqlTag("SELECT set_config('app.tenant_id', ${id}, true)")],
      ['true in a query string', asQuery("SELECT set_config('app.tenant_id', $1, true)")],
      ['TRUE in upper case', asQuery("SELECT SET_CONFIG('app.tenant_id', $1, TRUE)")],
      ['across lines', asQuery("SELECT set_config(\n  'app.tenant_id',\n  $1,\n  true\n)")],
      ['SET LOCAL with =', asQuery('SET LOCAL app.tenant_id = $1')],
      ['SET LOCAL with TO, upper case', asQuery("SET LOCAL APP.TENANT_ID TO 'x'")],
      ['SET LOCAL in a sql tag', asSqlTag('SET LOCAL app.tenant_id = ${tenantId}')],
      ['the SET LOCAL fixture', readFixture('set-local-tenant')],
      [
        'a comment that mentions the false form',
        "// never set_config('x', 'y', false)\nexport {};\n",
      ],
    ])('@unit transaction-local app.tenant_id is allowed: %s', async (_label, source) => {
      const messages = await lintAs(APP_FILE, source);

      expect(errorRuleIds(messages)).not.toContain(SESSION_SET_CONFIG);
    });
  });

  describe('no SET ROLE', () => {
    it('@unit the fixture with SET ROLE fails with helpdesk/no-set-role', async () => {
      const messages = await lintAs('apps/api/src/plugins/tenant.ts', readFixture('set-role'));

      expect(errorRuleIds(messages)).toContain(SET_ROLE);
    });

    it.each([
      ['SET ROLE', asQuery('SET ROLE helpdesk_owner')],
      ['SET LOCAL ROLE', asQuery('SET LOCAL ROLE helpdesk_owner')],
      ['SET SESSION ROLE', asQuery('SET SESSION ROLE helpdesk_owner')],
      ['lower case', asQuery('set role helpdesk_owner')],
      ['extra spaces and a newline', asQuery('SET   LOCAL\n  ROLE helpdesk_owner')],
      [
        'inside a sql tag with an interpolated role',
        asSqlTag('SET LOCAL ROLE ${sql.identifier(role)}'),
      ],
      ['a plain string literal', "client.query('SET ROLE helpdesk_owner');\n"],
    ])('@unit SET ROLE is refused in app code: %s', async (_label, source) => {
      for (const at of [
        'apps/api/src/plugins/tenant.ts',
        'apps/worker/src/jobs/x.job.ts',
        'packages/services/src/ticket/ticket.repository.ts',
        'packages/db/src/client.ts',
      ]) {
        const messages = await lintAs(at, source);

        expect(errorRuleIds(messages), at).toContain(SET_ROLE);
      }
    });

    it.each([
      ['CREATE ROLE', asQuery('CREATE ROLE helpdesk_api LOGIN')],
      ['GRANT to a role', asQuery('GRANT SELECT ON ticket TO helpdesk_api')],
      ['a comment', '// SET ROLE is refused by lint\nexport {};\n'],
      ['unrelated SQL', asQuery('SELECT 1')],
    ])('@unit SQL that is not SET ROLE is allowed: %s', async (_label, source) => {
      const messages = await lintAs(APP_FILE, source);

      expect(errorRuleIds(messages)).not.toContain(SET_ROLE);
    });

    it.each([
      'packages/db/src/rls.integration.test.ts',
      'packages/services/src/ticket/update-ticket.test.ts',
      'packages/db/src/__fixtures__/postgres.ts',
      'packages/testing/src/tenancy/two-tenants.ts',
    ])('@unit leak tests may act as the app role: %s', async (at) => {
      const messages = await lintAs(at, asQuery('SET LOCAL ROLE helpdesk_api'));

      expect(errorRuleIds(messages)).not.toContain(SET_ROLE);
    });
  });

  describe('no sql.raw outside packages/db/src/tenant.ts', () => {
    it('@unit the fixture with sql.raw fails with helpdesk/no-sql-raw', async () => {
      const messages = await lintAs(
        'packages/services/src/ticket/search-tickets.ts',
        readFixture('sql-raw-outside-tenant'),
      );

      expect(errorRuleIds(messages)).toContain(SQL_RAW);
    });

    it.each([
      'packages/services/src/ticket/search-tickets.ts',
      'packages/db/src/seed.ts',
      'packages/db/src/tenant.test.ts',
      'apps/api/src/routes/tickets/tickets.handlers.ts',
      'apps/worker/src/jobs/x.job.ts',
    ])('@unit sql.raw is refused in %s', async (at) => {
      const messages = await lintAs(at, 'export const q = sql`ORDER BY ${sql.raw(column)}`;\n');

      expect(errorRuleIds(messages), at).toContain(SQL_RAW);
    });

    it('@unit sql.raw is the one allowed use in packages/db/src/tenant.ts', async () => {
      const messages = await lintAs(
        'packages/db/src/tenant.ts',
        "export const q = sql`SET ${sql.raw('x')}`;\n",
      );

      expect(errorRuleIds(messages)).not.toContain(SQL_RAW);
    });

    it.each([
      ['sql.identifier', 'export const q = sql`SELECT 1 FROM ${sql.identifier(name)}`;\n'],
      ['String.raw', 'export const p = String.raw`C:\\temp`;\n'],
      ['a different object called raw', 'export const v = response.raw(body);\n'],
    ])('@unit %s is not sql.raw', async (_label, source) => {
      const messages = await lintAs(APP_FILE, source);

      expect(errorRuleIds(messages)).not.toContain(SQL_RAW);
    });
  });

  it('@unit code that uses only the transaction-local form raises none of the three rules', async () => {
    const messages = await lintAs(APP_FILE, readFixture('tenant-safe'));

    expect(errorRuleIds(messages)).toEqual([]);
  });
});
