// Smoke test for the @helpdesk/e2e workspace: it builds, runs under Vitest and reaches the shared
// helpers it is allowed to use (@helpdesk/testing, per the dependency table). Story: INFRA-03.
// Playwright specs live in e2e/specs and run through `pnpm test:e2e`, not through this script.
import { afterEach, describe, expect, it } from 'vitest';
import { useFakeClock, type FakeClock } from '@helpdesk/testing/clock';

describe('@INFRA-03 e2e workspace', () => {
  let clock: FakeClock | undefined;
  afterEach(() => clock?.restore());

  it('@unit reaches @helpdesk/testing through its subpath exports', () => {
    clock = useFakeClock('2026-12-13T10:00:00Z');

    expect(clock.now().toISOString()).toBe('2026-12-13T10:00:00.000Z');
  });
});
