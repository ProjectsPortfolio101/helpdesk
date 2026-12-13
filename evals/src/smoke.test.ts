// Smoke test for the @helpdesk/evals workspace: it builds, runs under Vitest and reaches the shared
// helpers it is allowed to use (@helpdesk/testing, per the dependency table). Story: INFRA-03.
// The AI evaluation cases and the runner are added by the AI stories (AI-05); `pnpm eval` is theirs.
import { afterEach, describe, expect, it } from 'vitest';
import { useFakeClock, type FakeClock } from '@helpdesk/testing/clock';

describe('@INFRA-03 evals workspace', () => {
  let clock: FakeClock | undefined;
  afterEach(() => clock?.restore());

  it('@unit reaches @helpdesk/testing through its subpath exports', () => {
    clock = useFakeClock('2026-12-13T10:00:00Z');

    expect(clock.now().toISOString()).toBe('2026-12-13T10:00:00.000Z');
  });
});
