// Slim ESLint 10 layer (ADR 0001, INFRA-01). Oxlint is the main linter; ESLint only carries rules
// Oxlint cannot express. Custom rules (no hard-coded UI strings, lane boundaries) are added here
// by later stories.
import tseslint from 'typescript-eslint';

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
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: { parser: tseslint.parser },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportAllDeclaration',
          message:
            'Barrel files are not allowed: export from a package entry point in package.json "exports" instead.',
        },
      ],
    },
  },
];
