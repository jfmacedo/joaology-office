// How a fixture is started: in the sandbox of macOS, with limits of the kernel.
import { spawn, type ChildProcess } from 'node:child_process';
import { lstatSync } from 'node:fs';

/** Apple marks this tool as deprecated, so it is checked before every use. */
export const SANDBOX_TOOL = '/usr/bin/sandbox-exec';

/**
 * Everything is refused except what Node needs to start. Values are given
 * beside the text and never put into it. `sysctl-read` covers the page size
 * and the name and version of the system.
 */
export const PROFILE = `(version 1)
(deny default)
(allow process-exec (literal (param "NODE")))
(allow file-read*
  (literal "/")
  (literal (param "NODE"))
  (literal "/System/Library/OpenSSL/openssl.cnf")
  (literal "/dev/urandom")
  (subpath (param "RUN")))
(allow file-read-metadata (path-ancestors (param "RUN")))
(allow file-write-create file-write-data file-write-unlink
  (subpath (param "WORK")))
(allow sysctl-read (sysctl-name
  "hw.machine" "hw.pagesize" "hw.pagesize_compat"
  "kern.hostname" "kern.osrelease" "kern.ostype" "kern.version"))
`;

/**
 * Always the same text; everything else is an argument. It sets the limits for
 * memory dumps, the size of a file, open files and processor time. Then a
 * helper outside the sandbox waits on a line to this process. If the backend
 * ends in any way, the line breaks and the helper kills the whole group.
 * The line is closed in a step of its own: otherwise the shell keeps a second
 * one and hands it on to the code in the sandbox.
 */
const START = `ulimit -c 0 && ulimit -f "$1" && ulimit -n 64 && ulimit -t "$2" || exit 90
shift 2
(read -r _ <&3; kill -9 -$$) >/dev/null 2>&1 &
exec 3<&-
exec /usr/bin/env -i "$@"`;

/** Largest file, in the blocks of 1,024 bytes that this shell counts. */
const LARGEST_FILE = 2048;

export interface Place {
  /** Readable: the fixture and what it is told. */
  run: string;
  /** Writable, and where it starts. */
  work: string;
  program: string;
}

/** Only the tool of the system itself, which nobody else can change. */
export function isSystemTool(path: string): boolean {
  try {
    const stats = lstatSync(path);
    return stats.isFile() && stats.uid === 0 && (stats.mode & 0o022) === 0;
  } catch {
    return false;
  }
}

export function start(
  { run, work, program }: Place,
  seconds: number,
  profile: string,
): ChildProcess {
  const values = { NODE: process.execPath, RUN: run, WORK: work };
  return spawn(
    '/bin/sh',
    [
      '-c',
      START,
      'sh',
      String(LARGEST_FILE),
      String(seconds),
      SANDBOX_TOOL,
      ...Object.entries(values).flatMap(([name, value]) => [
        '-D',
        `${name}=${value}`,
      ]),
      '-p',
      profile,
      process.execPath,
      '--disable-warning=ExperimentalWarning',
      program,
    ],
    {
      cwd: work,
      env: {},
      // A group of its own, so that everything in it can be ended together.
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
    },
  );
}

/** False if nothing of it is left. */
export function killGroup(pid: number): boolean {
  try {
    process.kill(-pid, 'SIGKILL');
    return true;
  } catch (error) {
    // Anything else, such as EPERM, means that something may still be there.
    return (error as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}
