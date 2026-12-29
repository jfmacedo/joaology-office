/** Cities on the world clocks, from left to right. */
export const CLOCKS = [
  { city: 'Dublin', timeZone: 'Europe/Dublin' },
  { city: 'Paris', timeZone: 'Europe/Paris' },
  { city: 'Prague', timeZone: 'Europe/Prague' },
  { city: 'São Paulo', timeZone: 'America/Sao_Paulo' },
  { city: 'Tokyo', timeZone: 'Asia/Tokyo' },
] as const;

/** Angles of the clock hands in radians, clockwise from twelve. */
export function clockHands(
  now: Date,
  timeZone: string,
): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const read = (type: 'hour' | 'minute') =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const minutes = read('minute');
  return {
    hour: (((read('hour') % 12) + minutes / 60) / 12) * Math.PI * 2,
    minute: (minutes / 60) * Math.PI * 2,
  };
}
