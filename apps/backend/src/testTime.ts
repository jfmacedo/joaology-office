/**
 * How many milliseconds of processor time some work needs. Unlike the clock, it
 * doesn't count the time in which other programs had the processor.
 */
export function processorTime(work: () => void): number {
  const before = process.cpuUsage();
  work();
  const { user, system } = process.cpuUsage(before);
  return (user + system) / 1_000;
}
