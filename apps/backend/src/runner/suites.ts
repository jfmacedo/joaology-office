// The only code that the runner can run: harmless, invented and part of this
// repository. A caller gives a name from this list, never a path or a command.
export const SUITES = [
  'passes',
  'fails',
  'endless',
  'stubborn',
  'memory',
  'output',
  'large-file',
  'many-files',
  'locked-folder',
] as const;

export type SuiteName = (typeof SUITES)[number];

export const isSuiteName = (name: unknown): name is SuiteName =>
  SUITES.some((one) => one === name);

/** Tries to get out. It runs before every suite, see `containment.ts`. */
export const PROBE = 'probe';

export type FixtureName = SuiteName | typeof PROBE;
