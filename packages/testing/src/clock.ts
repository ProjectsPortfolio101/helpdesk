// Fake clock for tests: one call freezes Date, timers and Temporal, so timing rules (SLA, retries,
// presence leases) are tested by moving time, never by sleeping. Serves INFRA-03; see the test
// template in docs/architecture/templates/vitest-test.md.
import { vi } from 'vitest';

/** A running fake clock. Time stands still until `advance` or `advanceTo` moves it. */
export interface FakeClock {
  /** The current fake time. */
  now(): Date;
  /**
   * Moves time forward and runs every timer that falls due on the way, in order, awaiting the
   * promise callbacks they start.
   * @param ms a non-negative number of milliseconds.
   * @throws RangeError if `ms` is negative or not finite (time never runs backwards in a test).
   */
  advance(ms: number): Promise<void>;
  /**
   * Moves time forward to `target`, running the timers due on the way.
   * @throws RangeError if `target` is before the current fake time.
   */
  advanceTo(target: Date | string): Promise<void>;
  /** Gives the real clock and timers back. Call it in `afterEach`; it is safe to call twice. */
  restore(): void;
}

/** Default start: a fixed instant, so tests do not depend on the day they run. */
const DEFAULT_START = '2026-01-15T09:00:00.000Z';

/**
 * Starts a fake clock at `start`. It fakes `Date`, `setTimeout`, `setInterval` and `Temporal.Now`
 * together (Vitest's `vi.useFakeTimers`), so code that reads any of them sees the same instant.
 *
 * Must be paired with `restore()` (usually in `afterEach`): a fake clock left running leaks into the
 * next test in the same file.
 *
 * @param start the first instant; a `Date` or an ISO 8601 string. Defaults to 2026-01-15T09:00:00Z.
 */
export function useFakeClock(start: Date | string = DEFAULT_START): FakeClock {
  const startDate = new Date(start);
  if (Number.isNaN(startDate.getTime())) throw new RangeError(`Not a date: ${String(start)}`);
  vi.useFakeTimers({ now: startDate });
  let running = true;
  const advance = async (ms: number): Promise<void> => {
    if (!Number.isFinite(ms) || ms < 0) {
      throw new RangeError(`advance needs a finite number of milliseconds >= 0, got ${ms}`);
    }
    await vi.advanceTimersByTimeAsync(ms);
  };
  return {
    now: () => new Date(Date.now()),
    advance,
    async advanceTo(target) {
      const delta = new Date(target).getTime() - Date.now();
      if (Number.isNaN(delta) || delta < 0) {
        throw new RangeError(`advanceTo needs an instant at or after ${new Date().toISOString()}`);
      }
      await advance(delta);
    },
    restore() {
      if (!running) return;
      running = false;
      vi.useRealTimers();
    },
  };
}
