// Tests for the fake clock helper (clock.ts). Story: INFRA-03 ("packages/testing ships the shared
// helpers ... each has its own test"). No Docker needed.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFakeClock, type FakeClock } from './clock';

/**
 * Reads `Temporal.Now.instant()` as text. `Temporal` has no type in TypeScript's ES2024 lib, and the
 * fake clock replaces the global, so it is looked up on every call, never captured at import time.
 */
function temporalNow(): string {
  const { Temporal } = globalThis as unknown as {
    Temporal: { Now: { instant(): { toString(): string } } };
  };
  return Temporal.Now.instant().toString();
}

describe('@INFRA-03 clock.ts: a fake clock for timing tests', () => {
  let clock: FakeClock | undefined;
  afterEach(() => {
    clock?.restore();
    clock = undefined;
  });

  it('@unit starts at the given instant and stands still until advanced', async () => {
    clock = useFakeClock('2026-03-01T12:00:00Z');

    await Promise.resolve(); // let the event loop turn: a real clock would have moved on
    expect(clock.now().toISOString()).toBe('2026-03-01T12:00:00.000Z');
    expect(Date.now()).toBe(Date.parse('2026-03-01T12:00:00Z'));
  });

  it('@unit defaults to a fixed instant, not the day the test runs', () => {
    clock = useFakeClock();

    expect(clock.now().toISOString()).toBe('2026-01-15T09:00:00.000Z');
  });

  it('@unit accepts a Date as the start', () => {
    clock = useFakeClock(new Date('2027-02-03T04:05:06.789Z'));

    expect(clock.now().toISOString()).toBe('2027-02-03T04:05:06.789Z');
  });

  it('@unit advance moves Date.now and fires due timers in time order, not in the order they were set', async () => {
    clock = useFakeClock();
    const fired: string[] = [];
    setTimeout(() => fired.push('90s'), 90_000);
    setTimeout(() => fired.push('30s'), 30_000);
    setTimeout(() => fired.push('10min'), 600_000);

    await clock.advance(60_000);
    expect(fired).toEqual(['30s']);
    expect(clock.now().toISOString()).toBe('2026-01-15T09:01:00.000Z');

    await clock.advance(30_000);
    expect(fired).toEqual(['30s', '90s']);

    await clock.advance(600_000);
    expect(fired).toEqual(['30s', '90s', '10min']);
  });

  it('@unit advance runs every tick of an interval that falls inside the span', async () => {
    clock = useFakeClock();
    let ticks = 0;
    setInterval(() => (ticks += 1), 10_000);

    await clock.advance(35_000);

    expect(ticks).toBe(3);
  });

  it('@unit advance awaits the promise callbacks that a timer starts', async () => {
    clock = useFakeClock();
    let done = false;
    setTimeout(() => {
      void Promise.resolve().then(() => {
        done = true;
      });
    }, 1_000);

    await clock.advance(1_000);

    expect(done).toBe(true);
  });

  it('@unit advanceTo moves to an instant, and to the current instant is a no-op', async () => {
    clock = useFakeClock('2026-01-15T09:00:00Z');
    const fired: number[] = [];
    setTimeout(() => fired.push(Date.now()), 3_600_000);

    await clock.advanceTo('2026-01-15T10:00:00Z');
    expect(clock.now().toISOString()).toBe('2026-01-15T10:00:00.000Z');
    expect(fired).toEqual([Date.parse('2026-01-15T10:00:00Z')]);

    await clock.advanceTo(new Date('2026-01-15T10:00:00Z'));
    expect(clock.now().toISOString()).toBe('2026-01-15T10:00:00.000Z');
  });

  it('@unit Temporal.Now follows the same clock', async () => {
    clock = useFakeClock('2026-06-01T08:00:00Z');
    expect(temporalNow()).toBe('2026-06-01T08:00:00Z');

    await clock.advance(90_000);

    expect(temporalNow()).toBe('2026-06-01T08:01:30Z');
  });

  it.each([
    ['a negative number', -1],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
  ])('@unit advance refuses %s: time never runs backwards', async (_label, ms) => {
    clock = useFakeClock();

    await expect(clock.advance(ms)).rejects.toThrow(RangeError);
  });

  it('@unit advanceTo refuses an instant in the past', async () => {
    clock = useFakeClock('2026-01-15T09:00:00Z');

    await expect(clock.advanceTo('2026-01-15T08:59:59Z')).rejects.toThrow(RangeError);
  });

  it('@unit a start that is not a date is refused before anything is faked', () => {
    expect(() => useFakeClock('not a date')).toThrow(RangeError);
    expect(vi.isFakeTimers()).toBe(false);
  });

  it('@unit restore gives back the real clock, and a second restore is harmless', () => {
    clock = useFakeClock('2026-01-15T09:00:00Z');
    expect(vi.isFakeTimers()).toBe(true);

    clock.restore();
    clock.restore();

    expect(vi.isFakeTimers()).toBe(false);
    expect(Date.now()).toBeGreaterThan(Date.parse('2026-12-01T00:00:00Z'));
  });
});
