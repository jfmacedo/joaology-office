// Runs a known test suite in isolation, or refuses. An experiment: it is off
// unless a test or `npm run verify-isolation` turns it on, and nothing in the
// backend uses it. No employee can reach it, see `security/gateway.ts`.
import { execFile, type ChildProcess } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { findEscapes, type Targets } from './containment.ts';
import {
  isSystemTool,
  killGroup,
  PROFILE,
  SANDBOX_TOOL,
  start,
} from './sandbox.ts';
import { isSuiteName, PROBE, type FixtureName } from './suites.ts';

export interface Limits {
  milliseconds: number;
  /** Measured every few milliseconds, so it can be passed for a moment. */
  megabytes: number;
  /** Everything it prints, in bytes. */
  output: number;
  /** Everything in its folder, in bytes and entries. */
  disk: number;
  entries: number;
}

export const LIMITS: Readonly<Limits> = {
  milliseconds: 10_000,
  megabytes: 256,
  output: 64 * 1024,
  disk: 5 * 1024 * 1024,
  entries: 200,
};

const PAUSE = 15;

export type Refusal =
  | 'disabled'
  | 'unknown_suite'
  | 'busy'
  | 'cancelled'
  /** No tool for it on this computer. */
  | 'unsupported'
  /** The sandbox let something through, or the check didn't work. */
  | 'not_contained'
  /** Something was left behind earlier. Stays so until a restart. */
  | 'not_clean';

export type Stop =
  | 'time'
  | 'memory'
  | 'output'
  | 'disk'
  | 'cancelled'
  /** What it uses couldn't be measured, so it can't be limited either. */
  | 'unmeasured'
  /** The system ended it, for example at a limit of the kernel. */
  | 'ended';

export interface Usage {
  milliseconds: number;
  /** The most that was measured. */
  megabytes: number;
}

export type Outcome =
  | { state: 'refused'; reason: Refusal; escapes?: string[] }
  | { state: 'stopped'; reason: Stop; usage: Usage }
  | {
      state: 'finished';
      passed: boolean;
      /** Untrusted text. */
      output: string;
      usage: Usage;
    };

type Finished = Exclude<Outcome, { state: 'refused' }>;

export interface RunnerOptions {
  /** Only for tests and the check by the CEO. */
  experiment?: boolean;
  limits?: Partial<Limits>;
  /** For tests of what happens if one of them is wrong. */
  tool?: string;
  profile?: string;
  platform?: NodeJS.Platform;
  measure?: (pid: number) => Promise<number | undefined>;
}

/** Memory in megabytes, or undefined if it can't be told. */
const measureMemory = (pid: number) =>
  new Promise<number | undefined>((resolve) => {
    execFile(
      '/bin/ps',
      ['-o', 'rss=', '-p', String(pid)],
      { env: {}, timeout: 1000 },
      (error, text) => {
        const kilobytes = Number(text.trim() || NaN);
        resolve(
          error || !Number.isFinite(kilobytes) ? undefined : kilobytes / 1024,
        );
      },
    );
  });

/** Follows no links. Stops counting once there is too much. */
function isTooFull(folder: string, { disk, entries }: Limits): boolean {
  let bytes = 0;
  let count = 0;
  const waiting = [folder];
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    for (const name of readdirSync(next)) {
      const path = join(next, name);
      const stats = lstatSync(path, { throwIfNoEntry: false });
      if (!stats) continue;
      count += 1;
      bytes += stats.size;
      if (count > entries || bytes > disk) return true;
      if (stats.isDirectory()) waiting.push(path);
    }
  }
  return false;
}

/** Also opens folders that were made without access, so they can go. */
function removeFolder(folder: string) {
  const unlock = (path: string) => {
    chmodSync(path, 0o700);
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      if (entry.isDirectory()) unlock(join(path, entry.name));
    }
  };
  unlock(folder);
  rmSync(folder, { recursive: true });
}

export function createRunner({
  experiment = false,
  limits: changed,
  tool = SANDBOX_TOOL,
  profile = PROFILE,
  platform = process.platform,
  measure = measureMemory,
}: RunnerOptions = {}) {
  const limits = { ...LIMITS, ...changed };
  let busy = false;
  let clean = true;

  /** Watches it until it has ended, and ends it at the first limit. */
  async function watch(
    child: ChildProcess,
    work: string,
    signal?: AbortSignal,
  ): Promise<Finished> {
    const began = performance.now();
    const passedTime = () => performance.now() - began;
    let reason: Stop | undefined;
    let ended = false;
    let peak = 0;
    const chunks: Buffer[] = [];
    let printed = 0;
    const stop = (why: Stop) => {
      if (ended) return;
      reason ??= why;
      if (child.pid) killGroup(child.pid);
    };
    const exit = new Promise<[number | null, NodeJS.Signals | null]>(
      (resolve) => {
        const end = (code: number | null, by: NodeJS.Signals | null) => {
          ended = true;
          resolve([code, by]);
        };
        child.once('exit', end);
        child.once('error', () => {
          end(null, null);
        });
      },
    );
    for (const stream of [child.stdout, child.stderr]) {
      stream?.on('data', (chunk: Buffer) => {
        printed += chunk.length;
        if (printed > limits.output) stop('output');
        else chunks.push(chunk);
      });
    }
    // The line breaks when the helper is killed. That is no problem.
    child.stdio[3]?.on('error', () => undefined);
    const closed = new Promise((resolve) => {
      child.once('close', resolve);
      child.once('error', resolve);
    });
    const clock = setTimeout(() => {
      stop('time');
    }, limits.milliseconds);
    const cancel = () => {
      stop('cancelled');
    };
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();

    let missed = 0;
    while (!ended && !reason && child.pid) {
      const megabytes = await measure(child.pid);
      // It can end while it is measured, so only the second time counts.
      missed = megabytes === undefined ? missed + 1 : 0;
      peak = Math.max(peak, megabytes ?? 0);
      if (missed > 1) stop('unmeasured');
      if (peak > limits.megabytes) stop('memory');
      try {
        if (isTooFull(work, limits)) stop('disk');
      } catch {
        // A folder that can't be looked into can't be limited.
        stop('unmeasured');
      }
      await sleep(PAUSE);
    }
    const [code, by] = await exit;
    clearTimeout(clock);
    signal?.removeEventListener('abort', cancel);
    // The helper is still there, and nothing else may be.
    if (child.pid) {
      for (let left = 200; killGroup(child.pid); left -= 1) {
        if (left === 0) throw new Error('A process was left behind');
        await sleep(5);
      }
    }
    await closed;
    // Short runs can be over before they were looked at.
    try {
      if (isTooFull(work, limits)) reason ??= 'disk';
    } catch {
      reason ??= 'unmeasured';
    }
    const usage = {
      milliseconds: Math.round(passedTime()),
      megabytes: Math.round(peak),
    };
    if (!reason && (by || code === null)) reason = 'ended';
    return reason
      ? { state: 'stopped', reason, usage }
      : {
          state: 'finished',
          passed: code === 0,
          output: Buffer.concat(chunks).toString('utf8'),
          usage,
        };
  }

  async function execute(
    fixture: FixtureName,
    signal?: AbortSignal,
    targets?: Targets,
  ): Promise<Finished> {
    const run = mkdtempSync(join(realpathSync(tmpdir()), 'office-run-'));
    try {
      const work = join(run, 'work');
      const program = join(run, 'suite.mts');
      mkdirSync(work, { mode: 0o700 });
      copyFileSync(
        join(import.meta.dirname, 'fixtures', `${fixture}.ts`),
        program,
      );
      if (targets) {
        writeFileSync(join(run, 'targets.json'), JSON.stringify(targets));
      }
      const seconds = Math.ceil(limits.milliseconds / 1000);
      const child = start({ run, work, program }, seconds, profile);
      return await watch(child, work, signal);
    } catch (error) {
      clean = false;
      throw error;
    } finally {
      try {
        removeFolder(run);
      } catch {
        clean = false;
      }
    }
  }

  async function runContained(
    suite: FixtureName,
    signal?: AbortSignal,
  ): Promise<Outcome> {
    const escapes = await findEscapes(async (targets) => {
      const result = await execute(PROBE, signal, targets);
      return result.state === 'finished' && result.passed ? result.output : '';
    });
    if (signal?.aborted) return { state: 'refused', reason: 'cancelled' };
    if (!clean) return { state: 'refused', reason: 'not_clean' };
    if (escapes.length > 0) {
      return { state: 'refused', reason: 'not_contained', escapes };
    }
    const result = await execute(suite, signal);
    return clean ? result : { state: 'refused', reason: 'not_clean' };
  }

  return {
    /** Never throws. A name that isn't known is refused, whatever it holds. */
    async run(suite: unknown, signal?: AbortSignal): Promise<Outcome> {
      const refuse = (reason: Refusal): Outcome => ({
        state: 'refused',
        reason,
      });
      if (!experiment) return refuse('disabled');
      if (!isSuiteName(suite)) return refuse('unknown_suite');
      if (!clean) return refuse('not_clean');
      if (busy) return refuse('busy');
      if (signal?.aborted) return refuse('cancelled');
      if (platform !== 'darwin' || !isSystemTool(tool)) {
        return refuse('unsupported');
      }
      busy = true;
      try {
        return await runContained(suite, signal);
      } catch {
        return refuse(clean ? 'not_contained' : 'not_clean');
      } finally {
        busy = false;
      }
    },
  };
}

export type Runner = ReturnType<typeof createRunner>;
