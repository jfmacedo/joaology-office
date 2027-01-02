// Scans what is staged for a commit with Gitleaks (SEC10). It runs only when it
// is asked to, installs nothing and downloads nothing. First it shows that the
// scanner finds an invented key. Whatever goes wrong counts as a failure.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The same as in the CI workflow. */
export const GITLEAKS_VERSION = '8.30.1';
/** Otherwise every kind of error would look like a leak. */
const LEAKS = 42;

export type ScanResult =
  | 'clean'
  | 'nothing_staged'
  | 'leaks'
  | 'missing'
  | 'wrong_version'
  | 'not_reliable';

/** Without settings that could point to another repository or other rules. */
const environment = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^(GIT|GITLEAKS)_/.test(name),
  ),
);

const run = (command: string, parameters: readonly string[], folder: string) =>
  spawnSync(command, parameters, {
    cwd: folder,
    env: environment,
    encoding: 'utf8',
  });

export function checkSecrets({
  folder,
  tool,
  show = () => undefined,
}: {
  folder: string;
  tool: string;
  show?: (report: string) => void;
}): ScanResult {
  const version = run(tool, ['version'], folder);
  if (version.error) return 'missing';
  if (version.stdout.trim() !== GITLEAKS_VERSION) return 'wrong_version';

  const scan = (place: string) =>
    run(
      tool,
      [
        'git',
        '--pre-commit',
        '--staged',
        '--redact',
        '--no-banner',
        '--verbose',
        `--exit-code=${String(LEAKS)}`,
        '.',
      ],
      place,
    );

  const trial = mkdtempSync(join(tmpdir(), 'office-secrets-'));
  try {
    // Made here, so that no key is ever written in this repository.
    const invented = ['ghp', 'a1B2c3D4e5F6'.repeat(3)].join('_');
    writeFileSync(join(trial, 'notes.txt'), `token = "${invented}"\n`);
    run('git', ['init', '--quiet'], trial);
    if (scan(trial).status !== 0) return 'not_reliable';
    run('git', ['add', 'notes.txt'], trial);
    const found = scan(trial);
    if (found.status !== LEAKS || found.stdout.includes(invented)) {
      return 'not_reliable';
    }
  } finally {
    rmSync(trial, { recursive: true });
  }

  const staged = run('git', ['diff', '--cached', '--quiet'], folder);
  if (staged.status === 0) return 'nothing_staged';
  if (staged.status !== 1) return 'not_reliable';
  const { status, stdout } = scan(folder);
  if (status === 0) return 'clean';
  if (status !== LEAKS) return 'not_reliable';
  show(stdout);
  return 'leaks';
}

const MESSAGES: Record<ScanResult, string> = {
  clean: 'No secrets were found in what is staged.',
  nothing_staged:
    'The scanner works, but nothing is staged. Run "git add" first.',
  leaks:
    'Do not commit this. Take the secret out, and revoke it if it is real.',
  missing: `Gitleaks ${GITLEAKS_VERSION} was not found, so nothing was checked. See docs/security/REPOSITORY_BOUNDARIES.md.`,
  wrong_version: `This is not Gitleaks ${GITLEAKS_VERSION}, so nothing was checked.`,
  not_reliable: 'The check did not work here, so don’t rely on it.',
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const result = checkSecrets({
    folder: process.cwd(),
    tool: process.env.GITLEAKS || 'gitleaks',
    show: (report) => {
      console.log(report);
    },
  });
  console.log(MESSAGES[result]);
  process.exitCode = result === 'clean' || result === 'nothing_staged' ? 0 : 1;
}
