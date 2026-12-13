// Slim ESLint 10 layer (ADR 0001, INFRA-01). Oxlint is the main linter; ESLint only carries rules
// Oxlint cannot express: the barrel-file ban, the import boundaries generated from boundaries.json and
// the three tenant-safety rules (INFRA-03). Later stories add their own custom rules here.
import tseslint from 'typescript-eslint';
import { boundaryBlocks } from './boundaries.js';
import helpdesk from './plugin.js';

const BARREL_MESSAGE =
  'Barrel files are not allowed: re-exporting from another module is banned. Expose entry points through package.json "exports" instead.';

/**
 * Shared flat config. Parses TypeScript without type information (Oxlint does the type-aware work)
 * and enforces the "no barrel files" repo rule from CLAUDE.md.
 */
export default [
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/coverage/**',
      '.claude/worktrees/**',
    ],
  },
  {
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    languageOptions: { parser: tseslint.parser },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          // `export * from './x'` and `export * as ns from './x'`.
          selector: 'ExportAllDeclaration',
          message: BARREL_MESSAGE,
        },
        {
          // `export { a } from './x'` and `export { default as b } from './x'`. A file may still
          // export its own declarations: those have no `source`.
          selector: 'ExportNamedDeclaration[source]',
          message: BARREL_MESSAGE,
        },
      ],
    },
  },
  ...boundaryBlocks,
  {
    // Tenant-safety rules (ADR 0002): app.tenant_id is transaction-local, the connection never
    // changes role, and no SQL text is built from input.
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    plugins: { helpdesk },
    rules: {
      'helpdesk/no-session-set-config': 'error',
      'helpdesk/no-set-role': 'error',
      'helpdesk/no-sql-raw': 'error',
    },
  },
  {
    // Leak tests act as the app role on purpose, so tests, fixtures and the shared test helpers may
    // switch role. packages/db/src/seed.ts is a privileged seed tool: it connects as the owner and
    // drops to the app role to prove the demo data is visible under RLS (orchestrator, 13 Dec 2026).
    files: [
      '**/*.test.ts',
      '**/*.test.tsx',
      '**/__fixtures__/**',
      'packages/testing/**',
      'packages/db/src/seed.ts',
    ],
    rules: { 'helpdesk/no-set-role': 'off' },
  },
  {
    // The one file allowed to use sql.raw, kept as the single place a future need would go (ADR 0002):
    // it is the tenant-scoping helper, reviewed under the security rule. It does not use sql.raw today
    // (it binds the tenant id as a parameter to set_config), so this exception is an allowance, not a use.
    files: ['packages/db/src/tenant.ts'],
    rules: { 'helpdesk/no-sql-raw': 'off' },
  },
  {
    // The rules' own sources and tests spell out the SQL they refuse (messages, regexes, deliberately
    // bad examples as strings), so the rules would flag them.
    files: ['packages/eslint-config/rules/**', 'packages/eslint-config/src/**/*.test.ts'],
    rules: { 'helpdesk/no-session-set-config': 'off', 'helpdesk/no-set-role': 'off' },
  },
];
