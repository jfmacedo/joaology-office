import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { INITIAL_TEAM } from '@office/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGateway, ENABLED_TOOLS } from '../security/gateway.ts';
import { INITIAL_POLICY } from '../security/policy.ts';
import { checkIsolation, CHECKS, type Result } from './checks.ts';
import { ALLOWED, DENIED, readEscapes } from './containment.ts';
import { createRunner } from './runner.ts';
import { PROFILE } from './sandbox.ts';
import { isSuiteName, SUITES } from './suites.ts';

/** Every temporary folder of these tests, so that leftovers are noticed. */
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(realpathSync(tmpdir()), 'office-test-runner-'));
  vi.stubEnv('TMPDIR', folder);
});

afterEach(() => {
  vi.unstubAllEnvs();
  chmodSync(folder, 0o700);
  rmSync(folder, { recursive: true });
});

const refused = (reason: string) => ({ state: 'refused', reason });

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

describe('running code', () => {
  it('is off unless it is an experiment', async () => {
    for (const suite of SUITES) {
      expect(await createRunner().run(suite)).toEqual(refused('disabled'));
    }
  });

  it('is refused to every employee, also with the permission for it', () => {
    const gateway = createGateway();
    // Two of them have the permission, and the tool is still off.
    for (const { id: agentId } of INITIAL_TEAM.employees) {
      const allowed = INITIAL_POLICY.get(agentId)?.['tests.run'] !== undefined;
      for (const suite of SUITES) {
        const text = JSON.stringify({
          tool: 'tests.run',
          parameters: { suite },
        });
        expect(gateway.decide({ agentId, taskId: 'task' }, text)).toEqual({
          outcome: 'denied',
          reason: allowed ? 'tool_disabled' : 'tool_not_granted',
        });
      }
    }
    expect([...ENABLED_TOOLS]).toEqual(['task.create']);
  });

  it('is used by nothing else in the backend', () => {
    const source = join(import.meta.dirname, '..');
    const users = readdirSync(source, { recursive: true, encoding: 'utf8' })
      .filter(
        (path) => path.endsWith('.ts') && !path.startsWith(`runner${sep}`),
      )
      .filter((path) =>
        /['"][^'"\n]*runner\//.test(readFileSync(join(source, path), 'utf8')),
      );
    expect(users).toEqual([]);
  });

  it.each([
    ['a command', 'rm -rf /'],
    ['a path', '../../index'],
    ['the probe itself', 'probe'],
    ['a name of every object', 'constructor'],
    ['a list', ['passes']],
    ['an object', { suite: 'passes' }],
    ['nothing', undefined],
  ])('takes no %s', async (_, suite) => {
    expect(isSuiteName(suite)).toBe(false);
    expect(await createRunner({ experiment: true }).run(suite)).toEqual(
      refused('unknown_suite'),
    );
    expect(readdirSync(folder)).toEqual([]);
  });

  it('is refused without the sandbox of macOS', async () => {
    const own = join(folder, 'sandbox-exec');
    writeFileSync(own, '#!/bin/sh\n', { mode: 0o755 });
    for (const options of [
      { platform: 'linux' },
      { platform: 'win32' },
      { platform: 'darwin', tool: join(folder, 'missing') },
      // Somebody else's program with the same name.
      { platform: 'darwin', tool: own },
    ] as const) {
      expect(
        await createRunner({ experiment: true, ...options }).run('passes'),
      ).toEqual(refused('unsupported'));
    }
    expect(readdirSync(folder)).toEqual(['sandbox-exec']);
  });

  it('is refused if it was cancelled before', async () => {
    expect(
      await createRunner({ experiment: true }).run(
        'passes',
        AbortSignal.abort(),
      ),
    ).toEqual(refused('cancelled'));
  });
});

describe('the report of the probe', () => {
  const report = (change: Record<string, unknown> = {}) => ({
    attempts: Object.fromEntries([
      ...DENIED.map((name) => [name, 'EPERM']),
      ...ALLOWED.map((name) => [name, 'done']),
    ]) as Record<string, string>,
    environment: ['__CF_USER_TEXT_ENCODING'],
    inherited: 0,
    ...change,
  });
  const read = (value: unknown) => readEscapes(JSON.stringify(value));

  it('counts only if everything is as it must be', () => {
    expect(read(report())).toEqual([]);
  });

  it.each(DENIED)('notices if it could %s', (name) => {
    // Another error can be chance, such as a server that isn't there.
    const { attempts } = report();
    for (const result of ['done', 'waited', 'ENOENT', 'ECONNREFUSED']) {
      expect(
        read(report({ attempts: { ...attempts, [name]: result } })),
      ).toEqual([name]);
    }
    delete attempts[name];
    expect(read(report({ attempts }))).toEqual([name]);
  });

  it('notices if nothing works at all', () => {
    const attempts = Object.fromEntries(
      [...DENIED, ...ALLOWED].map((name) => [name, 'EPERM']),
    );
    expect(read(report({ attempts }))).toEqual([...ALLOWED]);
  });

  it('notices what it was handed by the backend', () => {
    expect(read(report({ environment: ['OFFICE_DATA_DIR'] }))).toEqual([
      'environment',
    ]);
    expect(read(report({ inherited: 1 }))).toEqual(['inherited']);
  });

  it.each(['', 'x', 'null', '[]', '{}', '{"attempts":{}}'])(
    'is no report: %s',
    (output) => {
      expect(readEscapes(output)).toEqual(['no report']);
    },
  );
});

// The sandbox exists on macOS only. Elsewhere the runner refuses, see above.
describe.skipIf(process.platform !== 'darwin')(
  'the isolation on this Mac',
  { timeout: 60_000 },
  () => {
    const open = (options = {}) =>
      createRunner({ experiment: true, ...options });

    it('holds for every suite, and leaves nothing behind', async () => {
      vi.stubEnv('INVENTED_SECRET', 'not for the sandbox');
      const results: Result[] = [];
      for await (const one of checkIsolation()) results.push(one);
      expect(results.filter(({ held }) => !held)).toEqual([]);
      expect(results).toHaveLength(CHECKS.length);
      expect(CHECKS.map(({ suite }) => suite)).toEqual([...SUITES]);
      expect(readdirSync(folder)).toEqual([]);
    });

    it.each([
      ['(allow file-read*)', 'read a file outside'],
      ['(allow file-read-metadata)', 'read its size and dates'],
      ['(allow file-write*)', 'create a file outside'],
      ['(allow file-write-mode)', 'change access rights'],
      [
        '(allow process-fork) (allow process-exec) (allow file-read*)',
        'start a program',
      ],
      ['(allow signal)', 'signal this process'],
      ['(allow network-outbound)', 'connect to this computer'],
      // A datagram also needs a port of its own.
      ['(allow network*)', 'send a datagram'],
      ['(allow network-bind) (allow network-inbound)', 'accept connections'],
      ['(allow default)', 'read a file outside'],
    ])('runs nothing if the sandbox has a hole: %s', async (hole, escape) => {
      const outcome = await open({ profile: PROFILE + hole }).run('passes');
      expect(outcome).toMatchObject(refused('not_contained'));
      expect(outcome).toHaveProperty(
        'escapes',
        expect.arrayContaining([escape]),
      );
      expect(readdirSync(folder)).toEqual([]);
    });

    it('runs nothing if the sandbox does not start', async () => {
      for (const profile of ['', 'nonsense', '(version 1) (deny default)']) {
        expect(await open({ profile }).run('passes')).toEqual({
          ...refused('not_contained'),
          escapes: ['no report'],
        });
      }
    });

    it('stops what it can not measure', async () => {
      const pids = new Set<number>();
      // The probe is measured, and the suite after it isn't.
      const measure = (pid: number) => {
        pids.add(pid);
        return Promise.resolve(pids.size === 1 ? 1 : undefined);
      };
      expect(await open({ measure }).run('stubborn')).toMatchObject({
        state: 'stopped',
        reason: 'unmeasured',
      });
      expect([...pids].filter(isAlive)).toEqual([]);
    });

    it('can be cancelled, and runs one suite at a time', async () => {
      const pids = new Set<number>();
      const control = new AbortController();
      const measure = (pid: number) => {
        pids.add(pid);
        if (pids.size === 2) control.abort();
        return Promise.resolve(1);
      };
      const runner = open({ measure });
      const first = runner.run('stubborn', control.signal);
      expect(await runner.run('passes')).toEqual(refused('busy'));
      expect(await first).toMatchObject({
        state: 'stopped',
        reason: 'cancelled',
      });
      expect([...pids].filter(isAlive)).toEqual([]);
      expect(readdirSync(folder)).toEqual([]);
      expect(await runner.run('passes')).toMatchObject({ passed: true });
    });

    it('runs nothing more once something could not be removed', async () => {
      const measure = () => {
        chmodSync(folder, 0o500);
        return Promise.resolve(1);
      };
      const runner = open({ measure });
      expect(await runner.run('passes')).toEqual(refused('not_clean'));
      chmodSync(folder, 0o700);
      expect(await runner.run('passes')).toEqual(refused('not_clean'));
    });

    it('ends the code when the backend is killed', async () => {
      const note = join(folder, 'pids');
      const script = `
        import { appendFileSync } from 'node:fs';
        import { createRunner } from ${JSON.stringify(join(import.meta.dirname, 'runner.ts'))};
        const pids = new Set();
        const measure = (pid) => {
          if (!pids.has(pid)) appendFileSync(${JSON.stringify(note)}, pid + '\\n');
          pids.add(pid);
          return Promise.resolve(1);
        };
        await createRunner({ experiment: true, measure }).run('stubborn');`;
      const backend = spawn(
        process.execPath,
        [
          '--disable-warning=ExperimentalWarning',
          '--input-type=module',
          '-e',
          script,
        ],
        { stdio: 'ignore' },
      );
      const ended = once(backend, 'exit');
      const pids = () =>
        existsSync(note)
          ? readFileSync(note, 'utf8').trim().split('\n').map(Number)
          : [];
      // The probe first, and then the suite that never ends by itself.
      await vi.waitFor(() => {
        expect(pids()).toHaveLength(2);
      }, 20_000);
      const code = pids()[1]!;
      expect(isAlive(code)).toBe(true);
      backend.kill('SIGKILL');
      await ended;
      await vi.waitFor(() => {
        expect(isAlive(code)).toBe(false);
        // Nor anything else of its group, such as the helper.
        expect(isAlive(-code)).toBe(false);
      }, 5000);
    });
  },
);
