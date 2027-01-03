import { describe, expect, it } from 'vitest';
import { expired, isDue } from './retention.ts';

/** Noon on this computer. December 28, 2026 is a Monday. */
const day = (date: number, hour = 12, month = 11) =>
  new Date(2026, month, date, hour).getTime();
const made = (...times: number[]) => times.map((createdAt) => ({ createdAt }));
const left = (times: number[], keepDaily: number, keepWeekly: number) => {
  const gone = new Set(
    expired(made(...times), { keepDaily, keepWeekly }).map(
      ({ createdAt }) => createdAt,
    ),
  );
  return times.filter((time) => !gone.has(time));
};

describe('when a backup is due', () => {
  it('is once for each period of the calendar', () => {
    expect(isDue('daily', undefined, day(30))).toBe(true);
    expect(isDue('daily', day(30, 0), day(30, 23))).toBe(false);
    expect(isDue('daily', day(29, 23), day(30, 0))).toBe(true);
    expect(isDue('twice-daily', day(30, 11), day(30, 12))).toBe(true);
    expect(isDue('twice-daily', day(30, 12), day(30, 23))).toBe(false);
    // Monday to Sunday.
    expect(isDue('weekly', day(28), day(31, 23))).toBe(false);
    expect(isDue('weekly', day(27), day(28, 0))).toBe(true);
  });

  it('is also after the clock was set back', () => {
    expect(isDue('daily', day(30), day(20))).toBe(true);
  });
});

describe('which backups are kept', () => {
  it('are 7 daily and 4 weekly ones', () => {
    const times = Array.from({ length: 60 }, (_, n) => day(31 - n));
    const kept = left(times, 7, 4);
    // Seven days, and the newest of each earlier week.
    expect(kept).toEqual([
      ...[31, 30, 29, 28, 27, 26, 25].map((date) => day(date)),
      day(20),
      day(13),
    ]);
  });

  it('are only the newest of a day, and other days count as they come', () => {
    expect(left([day(30, 9), day(30, 18), day(3)], 2, 0)).toEqual([
      day(30, 18),
      day(3),
    ]);
  });

  it('always include the newest', () => {
    expect(left([day(30), day(29)], 0, 0)).toEqual([day(30)]);
    expect(left([], 7, 4)).toEqual([]);
  });
});
