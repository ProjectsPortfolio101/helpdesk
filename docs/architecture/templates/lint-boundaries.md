# Template: boundary rules as data, enforced by lint

**Copy to:** `packages/eslint-config/boundaries.json` (the rules), a `boundaries` block in
`packages/eslint-config/eslint.js` (ESLint built-in `no-restricted-imports`), and
`scripts/check-boundaries.mjs` (package.json dependencies). Owner: devops-engineer.
No new dependency: `no-restricted-imports` ships with ESLint 10, and `typescript-eslint` is already in `@helpdesk/eslint-config`.

```js
// Boundary rules inside workspaces (repo-structure.md section "Dependency rules").
// Built-in no-restricted-imports, one block per glob. When two blocks match a file, the later one
// replaces the earlier for that rule, so each block spreads every shared pattern it still needs.
const SDKS_ONLY_IN_AI = { group: ['@anthropic-ai/sdk', 'ollama'], message: 'Only packages/ai calls a model (ai-engineer rules).' };
const BROWSER = [
  { group: ['@helpdesk/realtime/server/*'], message: 'Browser code imports only realtime/protocol and realtime/client.' },
  { group: ['socket.io'], message: 'socket.io (server) is for apps/api/src/realtime and realtime/server only.' },
  { group: ['@helpdesk/db', '@helpdesk/db/*', '@helpdesk/services/*'], message: 'Browser code never touches the database layer.' },
];

export const boundaries = [
  {
    files: ['packages/realtime/src/protocol/**', 'packages/realtime/src/client/**', 'apps/web/**', 'apps/widget/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [...BROWSER, SDKS_ONLY_IN_AI] }] },
  },
  {
    files: ['apps/api/src/routes/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['#src/realtime/*'], message: 'Routes and realtime meet only through services and the outbox.' },
          { group: ['drizzle-orm', 'drizzle-orm/*', '@helpdesk/db/schema/*'], message: 'Handlers call use cases in @helpdesk/services; no SQL here.' },
          SDKS_ONLY_IN_AI,
        ],
      }],
    },
  },
  {
    files: ['apps/api/src/realtime/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['#src/routes/*'], message: 'Realtime never imports routes; share code through @helpdesk/services.' }, SDKS_ONLY_IN_AI],
      }],
    },
  },
  {
    files: ['apps/web/src/features/*/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          ...BROWSER,
          SDKS_ONLY_IN_AI,
          // Inside its own feature a file uses relative imports, so any #src/features/ import is another feature.
          { group: ['#src/features/*'], message: 'A feature never imports another feature; move shared code to components/ or hooks/.' },
          { group: ['**/*.server', '**/*.server.ts'], message: 'Server-only module; import it from a server component or route only.' },
        ],
      }],
    },
  },
  {
    // typescript-eslint (already a dependency of this package) is used here for allowTypeImports.
    files: ['apps/widget/**'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', {
        patterns: [
          { group: ['@helpdesk/ui', '@helpdesk/ui/*', 'react', 'react-dom'], message: 'The widget is Preact and under 60 KB: no React or @helpdesk/ui.' },
          { group: ['zod', 'zod/*', '@helpdesk/api-spec/*'], allowTypeImports: true, message: 'Widget: `import type` only from api-spec; no Zod at runtime.' },
        ],
      }],
    },
  },
];
```

`check-boundaries.mjs` fails when a workspace's `dependencies` or `devDependencies` name a
`@helpdesk/*` package outside its `allow` list (or inside `deny`), or when a `devOnly` package appears
in `dependencies`. The ESLint layer handles what package.json cannot see: subpaths and folders.

```js
// Boundary rules inside workspaces (repo-structure.md section "Dependency rules").
// Built-in no-restricted-imports; one block per glob. Later blocks for the same file replace earlier
// ones for this rule, so each glob lists everything it bans.
const SDKS_ONLY_IN_AI = { group: ['@anthropic-ai/sdk', 'ollama'], message: 'Only packages/ai calls a model (ai-engineer rules).' };

export const boundaries = [
  {
    files: ['packages/realtime/src/protocol/**', 'packages/realtime/src/client/**', 'apps/web/**', 'apps/widget/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@helpdesk/realtime/server/*'], message: 'Browser code imports only realtime/protocol and realtime/client.' },
          { group: ['socket.io'], message: 'socket.io (server) is for apps/api/src/realtime and realtime/server only.' },
          SDKS_ONLY_IN_AI,
        ],
      }],
    },
  },
  {
    files: ['apps/api/src/routes/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['#src/realtime/*', '**/realtime/**'], message: 'Routes and realtime meet only through services and the outbox.' },
          { group: ['drizzle-orm', 'drizzle-orm/*', '@helpdesk/db/schema/*'], message: 'Handlers call use cases in @helpdesk/services; no SQL here.' },
          SDKS_ONLY_IN_AI,
        ],
      }],
    },
  },
  {
    files: ['apps/web/src/features/*/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['#src/features/*'], message: 'A feature never imports another feature; move shared code to components/ or hooks/.' },
          { group: ['**/*.server', '**/*.server.ts'], message: 'Server-only module; import it from a server component or route only.' },
          SDKS_ONLY_IN_AI,
        ],
      }],
    },
  },
  {
    files: ['apps/widget/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@helpdesk/ui', '@helpdesk/ui/*', 'react', 'react-dom'], message: 'The widget is Preact and under 60 KB: no React or @helpdesk/ui.' },
          { group: ['zod', 'zod/*'], message: 'Import api-spec types with `import type`; no Zod at runtime in the widget.', allowTypeImports: true },
        ],
      }],
    },
  },
];
```
