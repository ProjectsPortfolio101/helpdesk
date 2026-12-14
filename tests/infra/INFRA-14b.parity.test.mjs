// INFRA-14b parity tests (@unit): the Status names and the board address in scripts/board-automation.mjs must
// equal what scripts/board.sh accepts (docs/stories/INFRA-14b.md, issue #263, Checkable rule "The Status names
// in the script equal those scripts/board.sh accepts"). Why: board.sh is the orchestrator's manual fallback and
// the automation must never move a card to a name the fallback would refuse, or use another board. The test
// reads board.sh from the working tree, so a change to either side fails here until the other follows.
// The interface under test (STATUS_NAMES, PROTECTED_STATUSES, DEFAULT_BOARD_OWNER, DEFAULT_BOARD_NUMBER,
// targetStatus) is written in the header of INFRA-14b.decisions.test.mjs.
// Needs node only; no network. Run: node --test tests/infra/INFRA-14b.parity.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const SCRIPT = join(ROOT, 'scripts', 'board-automation.mjs');
const BOARD_SH = readFileSync(join(ROOT, 'scripts', 'board.sh'), 'utf8');

/** Imports the script, with a clear failure while it does not exist yet. */
async function loadScript() {
  assert.ok(existsSync(SCRIPT), 'scripts/board-automation.mjs does not exist yet');
  return import(pathToFileURL(SCRIPT).href);
}

/** The Status names board.sh accepts, cut out of its `case "$mode" in` pattern line. */
function boardShStatuses() {
  const m = BOARD_SH.match(/^\s*(Backlog\|[^)\n]+)\)\s*;;/m);
  assert.ok(
    m,
    'could not find the Status pattern line in scripts/board.sh; if it changed, update this parser',
  );
  return m[1].split('|').map((name) => name.replace(/^"|"$/g, ''));
}

/** A default of board.sh written as NAME=${VAR:-default}. */
function boardShDefault(variable) {
  const m = BOARD_SH.match(new RegExp(`\\$\\{${variable}:-([^}]+)\\}`));
  assert.ok(m, `could not find the default of ${variable} in scripts/board.sh`);
  return m[1];
}

describe('@INFRA-14b The script and scripts/board.sh agree on the board (@unit)', () => {
  test('@INFRA-14b the parser reads the six Status names and the board defaults from board.sh (guards against comparing nothing)', () => {
    assert.deepEqual(boardShStatuses(), [
      'Backlog',
      'Ready',
      'In progress',
      'In review',
      'Needs Mohsin',
      'Done',
    ]);
    assert.equal(boardShDefault('BOARD_OWNER'), 'ProjectsPortfolio101');
    assert.equal(boardShDefault('BOARD_NUMBER'), '2');
  });

  test('@INFRA-14b the Status names in the script equal those scripts/board.sh accepts', async () => {
    const { STATUS_NAMES } = await loadScript();
    assert.deepEqual(
      [...STATUS_NAMES].sort((a, b) => a.localeCompare(b)),
      boardShStatuses().sort((a, b) => a.localeCompare(b)),
    );
  });

  test('@INFRA-14b the default board owner and number equal those of scripts/board.sh', async () => {
    const { DEFAULT_BOARD_OWNER, DEFAULT_BOARD_NUMBER } = await loadScript();
    assert.equal(DEFAULT_BOARD_OWNER, boardShDefault('BOARD_OWNER'));
    assert.equal(String(DEFAULT_BOARD_NUMBER), boardShDefault('BOARD_NUMBER'));
  });

  test('@INFRA-14b every Status the script can set or protect is one board.sh accepts', async () => {
    const { PROTECTED_STATUSES, targetStatus } = await loadScript();
    const accepted = boardShStatuses();
    for (const name of [...PROTECTED_STATUSES, targetStatus(true), targetStatus(false)]) {
      assert.ok(accepted.includes(name), `"${name}" is not a Status board.sh accepts`);
    }
  });

  test('@INFRA-14b the project fixture used by the tests lists exactly the Status options board.sh accepts', () => {
    const project = JSON.parse(
      readFileSync(join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14b', 'project.json'), 'utf8'),
    );
    const options = project.fields.find((f) => f.name === 'Status').options.map((o) => o.name);
    assert.deepEqual(options, boardShStatuses());
  });

  test('@INFRA-14b no project, field or option ID is stored in the script: they are found by name at run time', () => {
    assert.ok(existsSync(SCRIPT), 'scripts/board-automation.mjs does not exist yet');
    const ids = readFileSync(SCRIPT, 'utf8').match(/\bPVT[A-Z]*_[A-Za-z0-9_-]{6,}/g) ?? [];
    assert.deepEqual(ids, [], 'GitHub node IDs found in scripts/board-automation.mjs');
  });
});
