// INFRA-03 static and build tests (@unit): scenario "New workspaces build" and the checkable rules that
// are about files rather than behaviour: workspace layout, subpath exports, verify wiring, Renovate,
// the CI config check and "no new dependency". Reads files and runs pnpm scripts; needs no Docker.
// Run: node --test tests/infra/INFRA-03.static.test.mjs
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT, readManifest } from './lib/infra-03.mjs';

const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));

/** The four workspaces this story adds, by folder. */
const NEW_WORKSPACES = [
  ['packages/services', '@helpdesk/services'],
  ['packages/testing', '@helpdesk/testing'],
  ['e2e', '@helpdesk/e2e'],
  ['evals', '@helpdesk/evals'],
];

/**
 * The parent's environment with colour switched off for a child: FORCE_COLOR removed (so it cannot
 * override) and NO_COLOR set. Callers still run output through stripVTControlCharacters (node:util),
 * which removes ANSI escapes, as the guarantee if a tool ignores both.
 */
function colourFreeEnv() {
  const { FORCE_COLOR: _forced, ...rest } = process.env;
  return { ...rest, NO_COLOR: '1' };
}

/** Runs a pnpm script in one workspace; fails loudly if the filter matches nothing. Output has no ANSI codes. */
function pnpmRun(name, script) {
  const run = spawnSync(
    'pnpm',
    ['--filter', name, '--fail-if-no-match', 'run', '--silent', script],
    { cwd: ROOT, encoding: 'utf8', timeout: 600_000, env: colourFreeEnv() },
  );
  return { status: run.status, output: stripVTControlCharacters(`${run.stdout}${run.stderr}`) };
}

describe('@INFRA-03 New workspaces build (@unit)', () => {
  test('@INFRA-03 pnpm-workspace.yaml lists e2e and evals next to apps/* and packages/*', () => {
    const lines = read('pnpm-workspace.yaml')
      .split('\n')
      .map((l) => l.trim());

    for (const entry of ['- apps/*', '- packages/*', '- e2e', '- evals']) {
      assert.ok(lines.includes(entry), `pnpm-workspace.yaml has no "${entry}" entry`);
    }
  });

  test('@INFRA-03 turbo and pnpm both see the four new workspaces by name', () => {
    const run = spawnSync('pnpm', ['exec', 'turbo', 'ls', '--output=json'], {
      cwd: ROOT,
      encoding: 'utf8',
      env: colourFreeEnv(),
    });
    assert.equal(run.status, 0, stripVTControlCharacters(`${run.stdout}${run.stderr}`));
    const names = JSON.parse(stripVTControlCharacters(run.stdout)).packages.items.map(
      (p) => p.name,
    );

    for (const [, name] of NEW_WORKSPACES) {
      assert.ok(names.includes(name), `turbo does not list ${name}; it lists ${names.join(', ')}`);
    }
  });

  for (const [dir, name] of NEW_WORKSPACES) {
    describe(`${name}`, () => {
      test(`@INFRA-03 ${dir} follows CLAUDE.md: name, ESM, typescript-config, exports without a barrel`, () => {
        assert.ok(existsSync(join(ROOT, dir, 'package.json')), `${dir}/package.json is missing`);
        const manifest = readManifest(dir);

        assert.equal(manifest.name, name);
        assert.equal(manifest.type, 'module');
        assert.equal(manifest.private, true);
        assert.ok(
          'workspace:*' === manifest.devDependencies?.['@helpdesk/typescript-config'] ||
            'workspace:*' === manifest.dependencies?.['@helpdesk/typescript-config'],
          'must depend on @helpdesk/typescript-config',
        );
        const tsconfig = json(`${dir}/tsconfig.json`);
        assert.match(
          tsconfig.extends,
          /^@helpdesk\/typescript-config\/(base|node)\.json$/,
          `${dir}/tsconfig.json must extend @helpdesk/typescript-config`,
        );
        // No barrel: no export entry may point at an index file that only re-exports.
        for (const target of Object.values(manifest.exports ?? {})) {
          assert.doesNotMatch(String(target), /\/index\.ts$/, `${dir} exports a barrel: ${target}`);
        }
      });

      test(`@INFRA-03 ${dir} typecheck is green`, () => {
        const { status, output } = pnpmRun(name, 'typecheck');

        assert.equal(status, 0, output);
      });

      test(`@INFRA-03 ${dir} test is green with at least one real test`, () => {
        const { status, output } = pnpmRun(name, 'test');

        assert.equal(status, 0, output);
        // vitest prints "Tests  3 passed (3)"; "No test files found" must not count as green.
        assert.match(output, /Tests\s+\d+ passed/, `no passing test reported:\n${output}`);
        assert.doesNotMatch(output, /No test files found/);
      });
    });
  }

  test('@INFRA-03 scripts/e2e.sh no longer says e2e is not a workspace', () => {
    const script = read('scripts/e2e.sh');

    assert.doesNotMatch(script, /is not a workspace/);
    assert.doesNotMatch(script, /turbo cannot see edits there/);
  });
});

describe('@INFRA-03 Subpath exports in services and testing (@unit)', () => {
  /**
   * Puts a copy of the package's real package.json in a throwaway node_modules next to two probe files,
   * then resolves a subpath the way a consumer would. This proves the `exports` pattern, without
   * writing anything into packages/services or packages/testing. The probe is resolved, not loaded:
   * Node does not strip types from files under node_modules.
   */
  function resolveProbe(dir, name, subpath) {
    const sandbox = mkdtempSync(join(tmpdir(), 'infra03-exports-'));
    try {
      const pkgDir = join(sandbox, 'node_modules', ...name.split('/'));
      mkdirSync(join(pkgDir, 'src', 'deep'), { recursive: true });
      writeFileSync(join(pkgDir, 'package.json'), read(`${dir}/package.json`));
      writeFileSync(join(pkgDir, 'src', 'probe.ts'), 'export const probe = "top";\n');
      writeFileSync(join(pkgDir, 'src', 'deep', 'probe.ts'), 'export const probe = "deep";\n');
      writeFileSync(join(sandbox, 'consumer.mjs'), '');
      const resolved = createRequire(join(sandbox, 'consumer.mjs')).resolve(`${name}/${subpath}`);
      return relative(realpathSync(pkgDir), realpathSync(resolved));
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  }

  for (const [dir, name] of NEW_WORKSPACES.slice(0, 2)) {
    test(`@INFRA-03 ${name} exports every file under src by pattern: "./*": "./src/*.ts"`, () => {
      const exportsField = readManifest(dir).exports;

      assert.equal(exportsField?.['./*'], './src/*.ts');
    });

    test(`@INFRA-03 ${name} declares the #src/* subpath import once, as packages/db does`, () => {
      assert.equal(readManifest(dir).imports?.['#src/*'], './src/*.ts');
    });

    test(`@INFRA-03 a consumer can import ${name}/probe and ${name}/deep/probe without editing package.json`, () => {
      assert.ok(existsSync(join(ROOT, dir, 'package.json')), `${dir}/package.json is missing`);

      assert.equal(resolveProbe(dir, name, 'probe'), join('src', 'probe.ts'));
      assert.equal(resolveProbe(dir, name, 'deep/probe'), join('src', 'deep', 'probe.ts'));
    });
  }

  test('@INFRA-03 the real @helpdesk/testing subpath @helpdesk/testing/clock resolves to src/clock.ts', () => {
    const consumer = join(ROOT, 'e2e', 'package.json');
    assert.ok(existsSync(consumer), 'e2e/package.json is missing');

    const resolved = createRequire(consumer).resolve('@helpdesk/testing/clock');

    assert.ok(resolved.endsWith(join('packages', 'testing', 'src', 'clock.ts')), resolved);
  });
});

describe('@INFRA-03 pnpm verify runs the new checks (@unit)', () => {
  /** Script text reachable from the STEPS array of scripts/verify.sh, one level of `pnpm run` deep. */
  function verifyScriptText() {
    const steps =
      /STEPS=\(([^)]*)\)/.exec(read('scripts/verify.sh'))?.[1]?.trim().split(/\s+/) ?? [];
    const scripts = json('package.json').scripts;
    const own = steps.map((s) => scripts[s] ?? '');
    const nested = own.flatMap((text) =>
      [...text.matchAll(/(?:pnpm|npm) run (?:--silent )?([\w:-]+)/g)].map(
        (m) => scripts[m[1]] ?? '',
      ),
    );
    return [...own, ...nested, read('scripts/verify.sh')].join('\n');
  }

  test('@INFRA-03 a verify step runs scripts/check-boundaries.mjs', () => {
    assert.match(verifyScriptText(), /scripts\/check-boundaries\.mjs/);
  });

  test('@INFRA-03 a verify step runs scripts/check-tokens.mjs', () => {
    assert.match(verifyScriptText(), /scripts\/check-tokens\.mjs/);
  });

  test('@INFRA-03 the lint step still runs both oxlint and eslint', () => {
    const lint = json('package.json').scripts.lint;

    assert.match(lint, /oxlint/);
    assert.match(lint, /eslint/);
  });

  test('@INFRA-03 the root test scripts reach the four new workspaces through turbo', () => {
    const scripts = json('package.json').scripts;

    assert.match(scripts.test, /turbo run test/);
    assert.match(scripts.typecheck, /turbo run typecheck/);
  });
});

describe('@INFRA-03 packages/ui exports the theme (@unit)', () => {
  test('@INFRA-03 @helpdesk/ui exports ./src/styles/theme.css', () => {
    const targets = Object.values(readManifest('packages/ui').exports ?? {}).map(String);

    assert.ok(
      targets.includes('./src/styles/theme.css'),
      `packages/ui exports: ${JSON.stringify(readManifest('packages/ui').exports)}`,
    );
  });
});

describe('@INFRA-03 Renovate and CI config (@unit)', () => {
  /** Rules of renovate.json that apply to better-auth, in order, for one update type. */
  function effectiveRuleFor(updateType) {
    const config = json('renovate.json');
    let effective = { ...config };
    for (const rule of config.packageRules ?? []) {
      const names = rule.matchPackageNames ?? rule.matchDepNames;
      if (names) {
        const positive = names.filter((n) => !n.startsWith('!'));
        const negative = names.filter((n) => n.startsWith('!')).map((n) => n.slice(1));
        if (positive.length && !positive.some((n) => n === 'better-auth' || n === '*')) continue;
        if (negative.includes('better-auth')) continue;
      }
      if (rule.excludePackageNames?.includes('better-auth')) continue;
      if (rule.matchManagers && !rule.matchManagers.includes('npm')) continue;
      if (rule.matchUpdateTypes && !rule.matchUpdateTypes.includes(updateType)) continue;
      const { description: _description, ...settings } = rule;
      const labels = [...(effective.labels ?? []), ...(settings.addLabels ?? [])];
      effective = { ...effective, ...settings, labels };
    }
    return effective;
  }

  test('@INFRA-03 renovate.json has a rule that names better-auth', () => {
    const rules = json('renovate.json').packageRules ?? [];
    const named = rules.filter((r) =>
      [...(r.matchPackageNames ?? []), ...(r.matchDepNames ?? [])].includes('better-auth'),
    );

    assert.ok(named.length > 0, 'no packageRule has better-auth in matchPackageNames');
  });

  for (const updateType of ['major', 'minor', 'patch']) {
    test(`@INFRA-03 a better-auth ${updateType} update gets its own PR, is never auto-merged, is labelled security and is pinned`, () => {
      const effective = effectiveRuleFor(updateType);

      assert.ok(
        effective.groupName === null || effective.groupName === undefined,
        `better-auth ${updateType} would join the group "${effective.groupName}"; set groupName to null in its rule`,
      );
      assert.equal(effective.automerge, false, 'automerge must be false, written out');
      assert.ok(effective.labels.includes('security'), `labels: ${effective.labels}`);
      assert.equal(effective.rangeStrategy, 'pin');
    });
  }

  test('@INFRA-03 the better-auth rule comes after the npm group rule, so it wins', () => {
    const rules = json('renovate.json').packageRules ?? [];
    const group = rules.findIndex((r) => r.groupName === 'npm minor and patch');
    const own = rules.findIndex((r) => (r.matchPackageNames ?? []).includes('better-auth'));

    assert.ok(own > group && group >= 0, `group rule at ${group}, better-auth rule at ${own}`);
  });

  /** The workflow step that validates renovate.json, or undefined. */
  function validatorStep() {
    const steps = read('.github/workflows/verify.yml').split(/\n\s+- (?=name:|uses:|run:)/);
    return steps.find((s) => s.includes('renovate-config-validator'));
  }

  test('@INFRA-03 verify.yml validates renovate.json with renovate-config-validator --strict through npx', () => {
    const step = validatorStep();

    assert.ok(step, 'no step of .github/workflows/verify.yml runs renovate-config-validator');
    assert.match(step, /npx/);
    assert.match(step, /--strict/);
    assert.match(step, /renovate\.json/);
  });

  test('@INFRA-03 the Renovate version in the CI step is an exact version, not a range or latest', () => {
    const step = validatorStep();

    assert.ok(step, 'no step of .github/workflows/verify.yml runs renovate-config-validator');
    assert.match(step, /renovate@\d+\.\d+\.\d+(?![\w.-])/);
    assert.doesNotMatch(step, /renovate@(latest|next|\^|~)/);
  });

  test('@INFRA-03 renovate is not added to any package.json (it runs through npx only)', () => {
    for (const rel of ['package.json', ...['apps', 'packages'].flatMap(listManifests)]) {
      const manifest = json(rel);
      for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
        assert.equal(manifest[field]?.renovate, undefined, `${rel} lists renovate in ${field}`);
      }
    }
  });

  test('@INFRA-03 CI runs on Node 26', () => {
    assert.match(read('.node-version').trim(), /^26\./);
    assert.match(read('.github/workflows/verify.yml'), /node-version-file: \.node-version/);
  });

  /** package.json paths one level under `parent`, relative to the repo root. */
  function listManifests(parent) {
    const out = spawnSync('ls', [join(ROOT, parent)], { encoding: 'utf8' }).stdout.split('\n');
    return out
      .filter(Boolean)
      .map((d) => `${parent}/${d}/package.json`)
      .filter((rel) => existsSync(join(ROOT, rel)));
  }
});

describe('@INFRA-03 No new dependency for the boundary checks and lint rules (@unit)', () => {
  const FORBIDDEN_TOOLS = [
    'eslint-plugin-boundaries',
    'eslint-plugin-import',
    'eslint-plugin-import-x',
    'eslint-plugin-no-restricted-paths',
    'dependency-cruiser',
    'madge',
    'yaml',
    'js-yaml',
    'glob',
    'fast-glob',
    'minimatch',
  ];

  test('@INFRA-03 no boundary or glob tool is a dependency of the root, eslint-config or any workspace', () => {
    const manifests = [
      'package.json',
      'packages/eslint-config/package.json',
      ...['apps', 'packages'].flatMap((p) =>
        spawnSync('ls', [join(ROOT, p)], { encoding: 'utf8' })
          .stdout.split('\n')
          .filter(Boolean)
          .map((d) => `${p}/${d}/package.json`)
          .filter((rel) => existsSync(join(ROOT, rel))),
      ),
    ];
    const found = [];
    for (const rel of manifests) {
      const manifest = json(rel);
      for (const field of ['dependencies', 'devDependencies']) {
        for (const tool of FORBIDDEN_TOOLS) {
          if (manifest[field]?.[tool] !== undefined) found.push(`${rel}: ${tool}`);
        }
      }
    }

    assert.deepEqual(found, []);
  });

  test('@INFRA-03 the scripts use only node: built-ins (no import of a package)', () => {
    for (const file of ['scripts/check-boundaries.mjs', 'scripts/check-tokens.mjs']) {
      assert.ok(existsSync(join(ROOT, file)), `${file} is missing`);
      const imports = [...read(file).matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)].map(
        (m) => m[1],
      );
      const external = imports.filter((s) => !s.startsWith('node:') && !s.startsWith('.'));

      assert.deepEqual(external, [], `${file} imports packages: ${external.join(', ')}`);
    }
  });
});
