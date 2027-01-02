export const PERIODS = ['today', 'week', 'month', 'all'] as const;
export type Period = (typeof PERIODS)[number];

export const isPeriod = (value: unknown): value is Period =>
  PERIODS.some((period) => period === value);

/** Whole days before today. */
const EARLIER_DAYS = { today: 0, week: 6, month: 29 };

/** Midnight on this computer, also when the clocks change in between. */
function midnight(now: number, days: number): number {
  const date = new Date(now);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
  ).getTime();
}

export const startOf = (period: Period, now: number): number =>
  period === 'all' ? 0 : midnight(now, -EARLIER_DAYS[period]);

export const nextMidnight = (now: number): number => midnight(now, 1);
