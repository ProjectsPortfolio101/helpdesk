// Slim ESLint 10 layer (ADR 0001, INFRA-01). Oxlint is the main linter; ESLint only carries rules
// Oxlint cannot express. Custom rules (no hard-coded UI strings, lane boundaries) are added here
// by later stories.
import tseslint from 'typescript-eslint';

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
];
