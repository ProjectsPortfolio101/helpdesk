// INFRA-16 static tests (@unit): Renovate must not offer a snapshot build of drizzle-orm, and drizzle
// updates must come in their own pull request at an exact version (docs/stories/INFRA-16.md, ADR 0001).
// Reads renovate.json only; evaluates the rule's own `allowedVersions`. No network, no Docker.
// Run: node --test tests/infra/INFRA-16.static.test.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const PACKAGE = 'drizzle-orm';

/** Parsed renovate.json. */
const renovate = () => JSON.parse(readFileSync(join(ROOT, 'renovate.json'), 'utf8'));

/**
 * The package rule of renovate.json whose `matchPackageNames` includes `drizzle-orm`.
 * Fails with a plain message, rather than crashing, when no such rule exists.
 */
function drizzleRule() {
  const rule = (renovate().packageRules ?? []).find((r) =>
    (r.matchPackageNames ?? []).includes(PACKAGE),
  );
  assert.ok(
    rule,
    `renovate.json has no packageRule with "${PACKAGE}" in matchPackageNames; add one (INFRA-16)`,
  );
  return rule;
}

/**
 * Turns Renovate's regex form of `allowedVersions` into a predicate: `/re/flags` allows versions that
 * match, `!/re/flags` allows versions that do not. Fails with a clear message when the rule has no
 * `allowedVersions` or uses a form this test does not understand.
 *
 * @param {unknown} allowedVersions the rule's own value, never a copy of it
 * @returns {(version: string) => boolean} true when Renovate may offer the version
 */
function allowedVersionsPredicate(allowedVersions) {
  assert.equal(
    typeof allowedVersions,
    'string',
    `the "${PACKAGE}" rule has no allowedVersions string (found ${JSON.stringify(allowedVersions)})`,
  );
  const form = /^(!?)\/(.+)\/([a-z]*)$/s.exec(allowedVersions);
  assert.ok(
    form,
    `allowedVersions ${JSON.stringify(allowedVersions)} is not in the /re/ or !/re/ form`,
  );
  const [, negate, source, flags] = form;
  const regex = new RegExp(source, flags.replaceAll(/[gy]/g, ''));
  return (version) => regex.test(version) !== (negate === '!');
}

/** Whether the drizzle-orm rule allows `version`, using the rule's own `allowedVersions`. */
const isAllowed = (version) => allowedVersionsPredicate(drizzleRule().allowedVersions)(version);

describe('@INFRA-16 Renovate refuses a snapshot build of the database library (@unit)', () => {
  test('@INFRA-16 Renovate refuses a snapshot build of the database library', () => {
    assert.equal(isAllowed('1.0.0-rc.5-ab785fc'), false, '1.0.0-rc.5-ab785fc must not be allowed');
  });
});

describe('@INFRA-16 Renovate still offers real releases of the database library (@unit)', () => {
  for (const version of ['1.0.0-rc.7', '1.0.0', '1.0.1', '1.1.0']) {
    test(`@INFRA-16 Renovate still offers real releases of the database library: ${version}`, () => {
      assert.equal(isAllowed(version), true, `${version} must be allowed`);
    });
  }
});

describe('@INFRA-16 Database library updates come in their own pull request at an exact version (@unit)', () => {
  test('@INFRA-16 Database library updates come in their own pull request at an exact version', () => {
    const rule = drizzleRule();

    assert.equal(rule.groupName, null, 'groupName must be null so drizzle leaves the npm group');
    assert.equal(rule.rangeStrategy, 'pin', 'rangeStrategy must be "pin"');
    assert.equal(rule.automerge, false, 'automerge must be false, written out');
  });
});
