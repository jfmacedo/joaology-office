// Shows on this Mac whether the isolation holds. Runs only the invented suites
// of this folder, opens no database and turns nothing on.
import { checkIsolation } from './checks.ts';
import { ALLOWED, DENIED } from './containment.ts';
import { LIMITS, type Outcome } from './runner.ts';

function describe(outcome: Outcome): string {
  if (outcome.state === 'refused') {
    const { reason, escapes = [] } = outcome;
    return [`refused: ${reason}`, ...escapes].join(', ');
  }
  const { milliseconds, megabytes } = outcome.usage;
  const result =
    outcome.state === 'stopped'
      ? `stopped: ${outcome.reason}`
      : outcome.passed
        ? 'passed'
        : 'failed';
  return `${result}, ${String(milliseconds)} ms, at most ${String(megabytes)} MB`;
}

console.log(
  `Before every suite, ${String(DENIED.length)} ways out must be refused and ${String(ALLOWED.length)} things must work.`,
);
console.log(`The limit for memory is ${String(LIMITS.megabytes)} MB.\n`);
let held = true;
for await (const one of checkIsolation()) {
  held &&= one.held;
  console.log(
    `${one.held ? 'ok    ' : 'FAILED'}  ${one.shows} (${describe(one.outcome)})`,
  );
}
console.log(
  held
    ? '\nThe isolation held in these checks. That is no approval: running code stays off for all employees.'
    : '\nThe isolation is not reliable here. Running code stays off for all employees.',
);
process.exitCode = held ? 0 : 1;
