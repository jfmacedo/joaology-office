// The emergency stop of the whole office as a real process: with a model that
// doesn't stop, a blocked database, restarts, and from the terminal. Everything
// in it is synthetic, in temporary folders and with invented keys.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as wait } from 'node:timers/promises';
import {
  PAUSE_EVERYWHERE_PATH,
  PAUSE_PATH,
  RESUME_PATH,
  type StopLine,
  type StopPart,
} from '@office/shared';
import { describe, expect, it, vi } from 'vitest';
import { pauseFile } from './storage/dataDirectory.ts';
import { pauseFromTerminal } from './supervision/pauseCommand.ts';
import {
  auditOf,
  createMac,
  createModel,
  expectNothingReadable,
  listen,
  MARK,
  SOPHIE,
  untilTask,
  WILL,
  type Mac,
} from './testMac.ts';

async function openOffice() {
  const model = await createModel();
  const mac = await createMac(model);
  await mac.start();
  await mac.setUp();
  return { model, mac };
}

async function addTask(mac: Mac, assigneeId: string) {
  const id = randomUUID();
  await mac.send('POST', '/api/tasks', {
    id,
    title: `${MARK} task`,
    description: '',
    assigneeId,
    priority: 'high',
    dueAt: null,
    language: 'en-GB',
    start: true,
  });
  return id;
}

/** One task that runs, and one that waits for its turn. */
async function busyOffice() {
  const { model, mac } = await openOffice();
  model.hold();
  const running = await addTask(mac, SOPHIE);
  await untilTask(mac, running, 'running');
  await vi.waitFor(() => {
    expect(model.open()).toBe(1);
  }, 10_000);
  const queued = await addTask(mac, WILL);
  return { model, mac, tasks: [running, queued] };
}

/** What a page that opens now is told about the pause. */
async function pauseOf(mac: Mac) {
  const heard = await listen(mac);
  heard.close();
  const [snapshot] = heard;
  if (snapshot?.type !== 'snapshot' || !snapshot.control.paused) {
    throw new Error('Not paused');
  }
  const { id, report = [] } = snapshot.control;
  const lineOf = (name: StopPart): StopLine | undefined =>
    report.find(({ part }) => part === name);
  return { id, report, lineOf };
}

const untilCertain = (mac: Mac) =>
  vi.waitFor(async () => {
    const pause = await pauseOf(mac);
    expect(pause.report.length).toBeGreaterThan(0);
    for (const line of pause.report) {
      expect(line).toMatchObject({ pending: 0, unconfirmed: false });
    }
    return pause;
  }, 30_000);

/** Another program that writes, and doesn't finish. */
function block(mac: Mac) {
  const database = new DatabaseSync(join(mac.base, 'database/office.db'));
  database.exec('PRAGMA busy_timeout = 10000; BEGIN IMMEDIATE');
  return () => {
    database.exec('ROLLBACK');
    database.close();
  };
}

async function expectNothingStarts(
  mac: Mac,
  tasks: readonly string[],
  problem = 'paused',
) {
  await wait(400);
  for (const id of tasks) {
    expect(await mac.taskOf(id)).toMatchObject({
      state: 'waiting_input',
      problem,
    });
  }
}

const command = (mac: Mac, patience = 15_000) => {
  const lines: string[] = [];
  return pauseFromTerminal({
    path: pauseFile(mac.base),
    port: mac.port,
    patience,
    say: (line) => lines.push(line),
  }).then((isCertain) => ({ isCertain, text: lines.join('\n') }));
};

describe.concurrent('the emergency stop', () => {
  it('reports what has stopped, and stays the same after a forced stop', async () => {
    const { model, mac, tasks } = await busyOffice();
    await mac.send('POST', PAUSE_PATH, {});
    const { id, lineOf } = await untilCertain(mac);
    expect(model.open()).toBe(0);
    expect(lineOf('ai')?.stopped).toBe(1);
    expect(lineOf('tasks')?.stopped).toBe(2);
    expect(lineOf('sessions')).toBeUndefined();
    // Backups go on.
    expect(await mac.backUp()).toMatchObject({ state: 'ok' });
    await mac.kill();
    await mac.start();
    const after = await pauseOf(mac);
    expect(after.id).toBe(id);
    expect(after.lineOf('tasks')?.stopped).toBe(2);
    const asked = model.requests.length;
    await mac.send('POST', RESUME_PATH, { id });
    await expectNothingStarts(mac, tasks);
    expect(model.requests).toHaveLength(asked);
    await mac.stop();
    expectNothingReadable(mac);
  });

  it('stops the AI also while the database is blocked, and saves the rest later', async () => {
    const { model, mac, tasks } = await busyOffice();
    const unblock = block(mac);
    try {
      const began = Date.now();
      await mac.send('POST', PAUSE_PATH, {});
      expect(Date.now() - began).toBeLessThan(4_000);
      await vi.waitFor(() => {
        expect(model.open()).toBe(0);
      }, 20_000);
      const { id, lineOf } = await pauseOf(mac);
      for (const part of ['approvals', 'tasks', 'meetings'] as const) {
        expect(lineOf(part)?.unconfirmed, part).toBe(true);
      }
      expect(lineOf('state')?.unconfirmed).toBe(false);
      // Otherwise the queued one would just go on.
      const refused = await mac.call('POST', RESUME_PATH, { id });
      expect(refused.status).toBe(503);
      expect(await refused.json()).toEqual({ error: 'stop_unconfirmed' });
    } finally {
      unblock();
    }
    const { id, lineOf } = await untilCertain(mac);
    expect(lineOf('tasks')?.stopped).toBe(2);
    await mac.send('POST', RESUME_PATH, { id });
    await expectNothingStarts(mac, tasks);
    await mac.stop();
    expect(auditOf(mac).filter((type) => /^(office|stop)-/.test(type))).toEqual(
      ['office-paused', 'stop-unconfirmed', 'office-resumed'],
    );
  });

  it('signs out everywhere at once, also if that is only saved after a crash', async () => {
    const { mac, tasks } = await busyOffice();
    const first = mac.cookie();
    await mac.signIn();
    const page = await listen(mac);
    const unblock = block(mac);
    try {
      const response = await mac.call('POST', PAUSE_EVERYWHERE_PATH, {});
      expect(response.ok).toBe(true);
      expect(await response.json()).toEqual({ status: 'signed_out' });
      await page.closed;
      const second = mac.cookie();
      for (const cookie of [first, second]) {
        expect(
          (await mac.call('GET', '/api/tasks', undefined, { cookie })).status,
        ).toBe(401);
      }
      await mac.kill();
    } finally {
      unblock();
    }
    await mac.start();
    for (const cookie of [first, mac.cookie()]) {
      expect(
        (await mac.call('GET', '/api/tasks', undefined, { cookie })).status,
      ).toBe(401);
    }
    await mac.signIn();
    const { lineOf } = await pauseOf(mac);
    expect(lineOf('sessions')).toMatchObject({
      stopped: 2,
      unconfirmed: false,
    });
    await expectNothingStarts(mac, tasks.slice(1));
    await mac.stop();
  });

  it('from the terminal is confirmed by the running office', async () => {
    const { model, mac, tasks } = await busyOffice();
    const { isCertain, text } = await command(mac);
    expect(isCertain, text).toBe(true);
    expect(text).toContain('Tasks: stopped, 2 ended');
    expect(text).toContain('Kept after a restart: saved');
    expect(text).not.toContain(MARK);
    expect(model.open()).toBe(0);
    await expectNothingStarts(mac, tasks);
    expect((await command(mac)).text).toContain('paused already');
    await mac.stop();
    const log = auditOf(mac);
    expect(log).toContain('office-paused-in-terminal');
    expect(log).not.toContain('office-paused');
  });

  it('from the terminal never claims that an office which hangs has stopped', async () => {
    const { mac, tasks } = await busyOffice();
    mac.freeze();
    const { isCertain, text } = await command(mac, 1_500);
    expect(isCertain).toBe(false);
    expect(text).toContain('NOT confirmed');
    mac.thaw();
    await untilCertain(mac);
    await expectNothingStarts(mac, tasks);
    await mac.stop();
  });

  it('from the terminal counts for an office that starts later', async () => {
    const { model, mac, tasks } = await busyOffice();
    await mac.kill();
    const { isCertain, text } = await command(mac);
    expect(isCertain).toBe(true);
    expect(text).toContain('not running');
    const asked = model.requests.length;
    await mac.start();
    const { lineOf } = await untilCertain(mac);
    expect(lineOf('tasks')?.stopped).toBe(1);
    await expectNothingStarts(mac, tasks.slice(1));
    await expectNothingStarts(mac, tasks.slice(0, 1), 'interrupted');
    expect(model.requests).toHaveLength(asked);
    await mac.stop();
    expect(auditOf(mac)).toContain('office-paused-in-terminal');
  });

  it('needs the folder of an office', async () => {
    await expect(
      pauseFromTerminal({ path: '/nowhere/at/all/paused.json', port: 1 }),
    ).rejects.toThrow('no data of an office');
  });
});
