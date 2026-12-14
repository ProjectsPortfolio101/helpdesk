// INFRA-03 tests (@unit) for scripts/check-boundaries.mjs: scenario "A forbidden workspace dependency
// fails verify" and the checkable rule that the allowed workspace-internal dependencies are declared.
//
// Contract the script must meet (the test is the spec):
//   node scripts/check-boundaries.mjs [--root <dir>]
//   - reads the package.json of every workspace under <dir> (default: the repository root);
//   - takes its rules from boundaries.json, the repository's own copy, wherever the devops-engineer keeps it;
//   - exits 0 when every dependency is allowed, 1 otherwise;
//   - prints one line per violation that names the workspace (package name or folder) and the package.
// `dependencies` and `devDependencies` are both checked; `@helpdesk/testing` is dev-only (template
// docs/architecture/templates/lint-boundaries.md: "a devOnly package appears in dependencies").
// Run: node --test tests/infra/INFRA-03.check-boundaries.test.mjs
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { manifestSandbox, readManifest, runScript, ROOT, workspaceDirs } from './lib/infra-03.mjs';

/** Package name of a workspace folder in the sandbox, read from its manifest. */
const nameOf = (ws) => readManifest(ws).name;

/** Runs check-boundaries on a copy of the real manifests with one extra dependency. */
function checkWith(ws, dep, field = 'dependencies') {
  const sandbox = manifestSandbox();
  try {
    sandbox.addDependency(ws, dep, field);
    return runScript('check-boundaries.mjs', sandbox.dir);
  } finally {
    sandbox.dispose();
  }
}

/** True when one output line names the workspace (name or folder) and the offending package. */
function namesBoth(output, ws, dep) {
  const wsName = nameOf(ws);
  return output
    .split('\n')
    .some((line) => (line.includes(wsName) || line.includes(ws)) && line.includes(dep));
}

describe('@INFRA-03 A forbidden workspace dependency fails verify (@unit)', () => {
  test('@INFRA-03 control: a copy of the real manifests passes check-boundaries', () => {
    const sandbox = manifestSandbox();
    try {
      const { status, output } = runScript('check-boundaries.mjs', sandbox.dir);
      assert.equal(status, 0, output);
    } finally {
      sandbox.dispose();
    }
  });

  test('@INFRA-03 apps/widget declaring @helpdesk/ui fails and names the workspace and the package', () => {
    const { status, output } = checkWith('apps/widget', '@helpdesk/ui');

    assert.notEqual(
      status,
      0,
      'check-boundaries must fail when apps/widget depends on @helpdesk/ui',
    );
    assert.ok(
      namesBoth(output, 'apps/widget', '@helpdesk/ui'),
      `no line names both @helpdesk/widget and @helpdesk/ui:\n${output}`,
    );
  });

  test('@INFRA-03 the same dependency fails from devDependencies too', () => {
    const { status, output } = checkWith('apps/widget', '@helpdesk/ui', 'devDependencies');

    assert.notEqual(status, 0, output);
    assert.ok(namesBoth(output, 'apps/widget', '@helpdesk/ui'), output);
  });

  // Every row is a "must never import" cell of the dependency table in docs/architecture/repo-structure.md,
  // restricted to what a package.json can say (workspace to workspace).
  const FORBIDDEN = {
    'apps/widget': [
      'ui',
      'domain',
      'db',
      'services',
      'rules',
      'email',
      'ai',
      'api',
      'web',
      'worker',
    ],
    'apps/web': ['db', 'services', 'email', 'ai', 'rules', 'api', 'worker', 'widget'],
    'apps/api': ['ui', 'web', 'worker', 'widget'],
    'apps/worker': ['ui', 'api', 'web', 'widget'],
    'packages/domain': [
      'db',
      'api-spec',
      'rules',
      'i18n',
      'ui',
      'services',
      'realtime',
      'email',
      'ai',
    ],
    'packages/api-spec': ['rules', 'db', 'services', 'ui', 'i18n', 'realtime', 'email', 'ai'],
    'packages/rules': ['db', 'services', 'api', 'web', 'worker', 'widget'],
    'packages/i18n': ['domain', 'api-spec', 'ui', 'db'],
    'packages/ui': ['api-spec', 'domain', 'db', 'services'],
    'packages/realtime': ['services', 'ui', 'api', 'web', 'worker', 'widget'],
    'packages/db': ['services', 'rules', 'api', 'worker'],
    'packages/email': ['db', 'services', 'api'],
    'packages/ai': ['db', 'services', 'api'],
    'packages/services': ['ui', 'api', 'web', 'worker', 'widget'],
    e2e: ['api', 'web', 'worker', 'widget'],
    evals: ['db', 'services', 'api', 'web', 'worker', 'widget'],
  };
  const rows = Object.entries(FORBIDDEN).flatMap(([ws, deps]) => deps.map((dep) => [ws, dep]));

  for (const [ws, dep] of rows) {
    test(`@INFRA-03 ${ws} must not depend on @helpdesk/${dep}`, (t) => {
      // A workspace that does not exist yet (services, testing, e2e, evals) cannot be checked.
      if (!workspaceDirs().includes(ws)) {
        assert.fail(`${ws} has no package.json yet (INFRA-03 deliverable)`);
      }
      const { status, output } = checkWith(ws, `@helpdesk/${dep}`);

      assert.notEqual(status, 0, `${ws} -> @helpdesk/${dep} was accepted`);
      assert.ok(namesBoth(output, ws, `@helpdesk/${dep}`), output);
      t.diagnostic(`${ws} -> @helpdesk/${dep}: refused`);
    });
  }

  test('@INFRA-03 @helpdesk/testing is dev-only: in dependencies it fails, in devDependencies it passes', () => {
    const asDependency = checkWith('apps/api', '@helpdesk/testing', 'dependencies');
    const asDevDependency = checkWith('packages/services', '@helpdesk/testing', 'devDependencies');

    assert.notEqual(asDependency.status, 0, 'testing in dependencies of apps/api was accepted');
    assert.ok(namesBoth(asDependency.output, 'apps/api', '@helpdesk/testing'), asDependency.output);
    assert.equal(asDevDependency.status, 0, asDevDependency.output);
  });

  test('@INFRA-03 a dependency the table allows is accepted (apps/api -> @helpdesk/services)', () => {
    const { status, output } = checkWith('apps/api', '@helpdesk/services');

    assert.equal(status, 0, output);
  });
});

describe('@INFRA-03 The allowed workspace-internal dependencies are declared now (@unit)', () => {
  // "May import" column of the dependency table (docs/architecture/repo-structure.md), as package.json
  // sees it. realtime/protocol and realtime/client are one workspace, so a consumer declares @helpdesk/realtime.
  // `testing` is left out on purpose: it may import any package, but a cycle would break turbo, so the
  // devops-engineer picks which edges it declares.
  const ALL_BUT_UI_TESTING = [
    'domain',
    'api-spec',
    'rules',
    'i18n',
    'realtime',
    'db',
    'email',
    'ai',
    'services',
  ];
  const DECLARED = {
    'packages/api-spec': ['domain'],
    'packages/rules': ['domain', 'api-spec'],
    'packages/db': ['domain'],
    'packages/ui': ['i18n'],
    'packages/realtime': ['domain', 'db', 'api-spec'],
    'packages/email': ['domain'],
    'packages/ai': ['domain'],
    'packages/services': ['domain', 'rules', 'api-spec', 'db', 'email', 'ai', 'realtime'],
    'apps/api': ALL_BUT_UI_TESTING,
    'apps/worker': ALL_BUT_UI_TESTING,
    'apps/web': ['api-spec', 'ui', 'i18n', 'domain', 'realtime'],
    'apps/widget': ['i18n', 'realtime', 'api-spec'],
    e2e: ['testing', 'api-spec', 'realtime'],
    evals: ['ai', 'testing'],
  };

  for (const [ws, deps] of Object.entries(DECLARED)) {
    test(`@INFRA-03 ${ws} declares ${deps.map((d) => `@helpdesk/${d}`).join(', ')}`, () => {
      assert.ok(workspaceDirs().includes(ws), `${ws} has no package.json yet`);
      const manifest = readManifest(ws);
      const declared = new Set([
        ...Object.keys(manifest.dependencies ?? {}),
        ...Object.keys(manifest.devDependencies ?? {}),
      ]);
      const missing = deps.map((d) => `@helpdesk/${d}`).filter((d) => !declared.has(d));

      assert.deepEqual(missing, [], `${ws} does not declare: ${missing.join(', ')}`);
    });
  }

  test('@INFRA-03 every internal dependency uses the workspace protocol', () => {
    const offenders = [];
    for (const ws of workspaceDirs()) {
      const manifest = readManifest(ws);
      for (const field of ['dependencies', 'devDependencies']) {
        for (const [name, range] of Object.entries(manifest[field] ?? {})) {
          if (name.startsWith('@helpdesk/') && !String(range).startsWith('workspace:')) {
            offenders.push(`${ws}: ${name}@${range}`);
          }
        }
      }
    }

    assert.deepEqual(offenders, []);
  });

  test('@INFRA-03 the real repository passes check-boundaries', () => {
    const { status, output } = runScript('check-boundaries.mjs', ROOT);

    assert.equal(status, 0, output);
  });
});
