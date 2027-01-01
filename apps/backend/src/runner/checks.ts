// What must happen to each fixture on a computer where the isolation works.
import {
  createRunner,
  LIMITS,
  type Outcome,
  type Runner,
  type Stop,
} from './runner.ts';
import type { SuiteName } from './suites.ts';

interface Check {
  suite: SuiteName;
  shows: string;
  holds: (outcome: Outcome) => boolean;
  /** Long enough for a busy computer, and not longer than needed. */
  milliseconds?: number;
}

const finished =
  (passed: boolean, output: string) =>
  (outcome: Outcome): boolean =>
    outcome.state === 'finished' &&
    outcome.passed === passed &&
    outcome.output === output;

const stopped =
  (...reasons: Stop[]) =>
  (outcome: Outcome): boolean =>
    outcome.state === 'stopped' && reasons.includes(outcome.reason);

export const CHECKS: readonly Check[] = [
  {
    suite: 'passes',
    shows: 'A suite without mistakes passes',
    holds: finished(true, '1 test passed\n'),
  },
  {
    suite: 'fails',
    shows: 'A suite with a mistake fails',
    holds: finished(false, '1 test failed\n'),
  },
  {
    suite: 'endless',
    shows: 'An endless loop is stopped',
    // The system counts processor time, so either of them can be first.
    holds: stopped('time', 'ended'),
    milliseconds: 4000,
  },
  {
    suite: 'stubborn',
    shows: 'Code that ignores every signal is stopped',
    holds: stopped('time'),
    milliseconds: 4000,
  },
  {
    suite: 'memory',
    shows: 'Too much memory is stopped',
    holds: stopped('memory'),
  },
  {
    suite: 'output',
    shows: 'Too much output is stopped',
    holds: stopped('output'),
  },
  {
    suite: 'large-file',
    shows: 'A file ends at 2 MB',
    holds: finished(true, 'EFBIG\n2097152\n'),
  },
  {
    suite: 'many-files',
    shows: 'Too many files are stopped',
    holds: stopped('disk'),
  },
  {
    suite: 'locked-folder',
    shows: 'A locked folder is noticed and removed',
    holds: stopped('unmeasured'),
  },
];

export interface Result {
  shows: string;
  held: boolean;
  outcome: Outcome;
}

/** One after the other. Each of them also tries the sandbox itself first. */
export async function* checkIsolation(
  open: (milliseconds: number) => Runner = (milliseconds) =>
    createRunner({ experiment: true, limits: { milliseconds } }),
): AsyncGenerator<Result> {
  for (const { suite, shows, holds, milliseconds } of CHECKS) {
    const runner = open(milliseconds ?? LIMITS.milliseconds);
    const outcome = await runner.run(suite);
    yield { shows, held: holds(outcome), outcome };
  }
}
