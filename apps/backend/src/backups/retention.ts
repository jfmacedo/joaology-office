import type { BackupFrequency, BackupSettings } from '@office/shared';

/** Days and weeks are those of this computer. A week starts on Monday. */
function dayOf(at: number): string {
  const time = new Date(at);
  return [time.getFullYear(), time.getMonth() + 1, time.getDate()].join('-');
}

function weekOf(at: number): string {
  const time = new Date(at);
  time.setHours(12, 0, 0, 0);
  time.setDate(time.getDate() - ((time.getDay() + 6) % 7));
  return dayOf(time.getTime());
}

const PERIODS: Record<BackupFrequency, (at: number) => string> = {
  'twice-daily': (at) =>
    `${dayOf(at)} ${new Date(at).getHours() < 12 ? 'morning' : 'afternoon'}`,
  daily: dayOf,
  weekly: weekOf,
};

/** Whether the present day, half day or week still has no backup. */
export const isDue = (
  frequency: BackupFrequency,
  latest: number | undefined,
  now: number,
): boolean =>
  latest === undefined ||
  PERIODS[frequency](latest) !== PERIODS[frequency](now);

/** The newest of each of the latest periods. */
function newestOfEach<One extends { createdAt: number }>(
  newestFirst: readonly One[],
  period: (at: number) => string,
  most: number,
): One[] {
  const found = new Map<string, One>();
  for (const one of newestFirst) {
    const key = period(one.createdAt);
    if (!found.has(key) && found.size < most) found.set(key, one);
  }
  return [...found.values()];
}

/** Whatever the CEO chooses, so many of the newest complete ones stay. */
const ALWAYS_KEPT = 3;

/** Made before this time, of any kind. Only complete ones may be given here. */
export const olderThan = <One extends { createdAt: number }>(
  backups: readonly One[],
  before: number,
): One[] =>
  backups
    .toSorted((one, other) => other.createdAt - one.createdAt)
    .slice(ALWAYS_KEPT)
    .filter(({ createdAt }) => createdAt < before);

/**
 * The backups that are no longer needed. Only complete, automatic ones may be
 * given here, so nothing else is ever deleted or counted.
 */
export function expired<One extends { createdAt: number }>(
  backups: readonly One[],
  { keepDaily, keepWeekly }: Pick<BackupSettings, 'keepDaily' | 'keepWeekly'>,
): One[] {
  const newestFirst = backups.toSorted(
    (one, other) => other.createdAt - one.createdAt,
  );
  const kept = new Set([
    // Whatever was chosen, the newest one always stays.
    ...newestFirst.slice(0, 1),
    ...newestOfEach(newestFirst, dayOf, keepDaily),
    ...newestOfEach(newestFirst, weekOf, keepWeekly),
  ]);
  return newestFirst.filter((one) => !kept.has(one));
}
