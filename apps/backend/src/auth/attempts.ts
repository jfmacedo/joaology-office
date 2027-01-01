const FREE_ATTEMPTS = 5;
const FIRST_WAIT = 30_000;
const LONGEST_WAIT = 15 * 60_000;

/** Slows down guessing. Every wait is twice as long as the one before. */
export function createAttempts(now: () => number) {
  let failures = 0;
  let blockedUntil = 0;
  return {
    /**
     * Counts an attempt before it is checked, so that many at once don't get
     * around the limit. Returns the seconds to wait, or 0 to go on.
     */
    start(): number {
      const wait = blockedUntil - now();
      if (wait > 0) return Math.ceil(wait / 1000);
      failures += 1;
      if (failures >= FREE_ATTEMPTS) {
        const doubled = FIRST_WAIT * 2 ** (failures - FREE_ATTEMPTS);
        blockedUntil = now() + Math.min(doubled, LONGEST_WAIT);
      }
      return 0;
    },
    succeeded() {
      failures = 0;
      blockedUntil = 0;
    },
  };
}
