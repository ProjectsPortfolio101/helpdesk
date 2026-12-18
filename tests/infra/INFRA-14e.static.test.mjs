// INFRA-14e static tests (@unit, @security): the docsOnlyExempt key of .github/pr-policy.json, the script
// header, and the wiring of the new tests into `pnpm verify` (docs/stories/INFRA-14e.md, issue #274).
// INFRA-14f (docs/stories/INFRA-14f.md, issue #293) moved the workflow rules for the pr-policy job and the
// test:infra-static coverage check to INFRA-14f.static.test.mjs, so the 14e listing-step checker, its two
// workflow fixtures and its one-wildcard check are gone from here (each is listed in the 14f PR). The header
// test is updated, not deleted: it now expects percent-encoding instead of JSON quoting.
// Needs node only. Run: node --test tests/infra/INFRA-14e.static.test.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const POLICY_JSON = join(ROOT, '.github', 'pr-policy.json');
const SCRIPT = join(ROOT, 'scripts', 'pr-policy.mjs');

describe('@INFRA-14e The policy file holds the docs-only rule and the five 14a prefixes (@unit @security)', () => {
  const policy = () => JSON.parse(readFileSync(POLICY_JSON, 'utf8'));

  test('@INFRA-14e docsOnlyExempt has the head prefixes, the file and the folder from the story', () => {
    assert.deepEqual(policy().docsOnlyExempt, {
      headPrefixes: ['docs/', 'design/'],
      files: ['CHANGELOG.md'],
      folders: ['docs/'],
    });
  });

  test('@INFRA-14e exemptPrefixes is still exactly the five 14a prefixes, with no docs/ and no design/', () => {
    assert.deepEqual(policy().exemptPrefixes, [
      'prd/',
      'meta/',
      'plan/',
      'renovate/',
      'dependabot/',
    ]);
  });
});

describe('@INFRA-14e The script header names the one exception to "output never repeats PR text" (@unit @security)', () => {
  test('@INFRA-14e the leading comment of scripts/pr-policy.mjs names exempt-branch-touches-code and percent-encoding (INFRA-14f replaced JSON quoting)', () => {
    // The header is the first block of "//" lines, up to the first line that is not one.
    const all = readFileSync(SCRIPT, 'utf8').split('\n');
    const end = all.findIndex((line) => !line.startsWith('//'));
    const header = all.slice(0, end === -1 ? all.length : end).join('\n');
    assert.match(header, /exempt-branch-touches-code/, 'the header does not name the rule');
    // INFRA-14f: the path is percent-encoded now, so the header must no longer say JSON.
    assert.match(header, /percent-encoded/, 'the header does not say the path is percent-encoded');
    assert.doesNotMatch(header, /JSON/, 'the header still says JSON');
  });
});
