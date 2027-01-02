// The whole office with everything in it, as a real process that is stopped,
// killed, restored and started again. Everything in it is synthetic.
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { cpSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import {
  APPROVALS_PATH,
  LOGOUT_PATH,
  PAUSE_PATH,
  type Conversation,
  type Task,
  type TaskDetails,
} from '@office/shared';
import { describe, expect, it, vi } from 'vitest';
import { prepareRestore, replaceData } from './backups/restore.ts';
import { createRecoveryKey, saveRecoveryKey } from './storage/keys.ts';
import { createKeyFile } from './testKeys.ts';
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
import { PASSWORD } from './testing.ts';

/** What a page sends for each kind of thing, so it can be sent again. */
const createThings = () => {
  const task = (assigneeId: string, title: string, start: boolean) => ({
    id: randomUUID(),
    title: `${MARK} ${title}`,
    description: `${MARK} ação, não?`,
    assigneeId,
    priority: 'medium',
    dueAt: null,
    language: 'pt-BR',
    start,
  });
  const memory = (text: string, audience: object) => ({
    id: randomUUID(),
    kind: 'fact',
    text: `${MARK} ${text}`,
    audience,
  });
  const conversation = (agentId: string, title: string) => ({
    id: randomUUID(),
    agentId,
    title: `${MARK} ${title}`,
    context: `${MARK} project of ${title}`,
  });
  return {
    done: task(SOPHIE, 'done', true),
    draft: task(WILL, 'draft', false),
    privateMemory: memory('budget is only for Will', {
      type: 'private',
      agentId: WILL,
    }),
    selectedMemory: memory('budget for the chosen ones', {
      type: 'selected',
      agentIds: [SOPHIE],
      departmentIds: ['finance'],
    }),
    sharedMemory: memory('budget for everyone', { type: 'everyone' }),
    garden: conversation(SOPHIE, 'garden'),
    house: conversation(SOPHIE, 'house'),
    money: conversation(WILL, 'money'),
    file: {
      id: randomUUID(),
      path: `${MARK}/notes.txt`,
      area: 'ceo-private',
      agentId: null,
      taskIds: [],
    },
  };
};
type Things = ReturnType<typeof createThings>;

/** Every request that adds something, with the address it goes to. */
const additions = (mac: Mac, things: Things) => {
  const { done, draft, privateMemory, selectedMemory, sharedMemory } = things;
  const { garden, house, money, file } = things;
  const post = (path: string, body: object) => (change?: object) =>
    mac.call('POST', path, { ...body, ...change });
  return [
    ...[done, draft].map((one) => ({
      add: post('/api/tasks', one),
      other: { title: 'Other' },
    })),
    ...[privateMemory, selectedMemory, sharedMemory].map((one) => ({
      add: post('/api/memories', one),
      other: { text: 'Other' },
    })),
    ...[garden, house, money].map((one) => ({
      add: post('/api/conversations', one),
      other: { agentId: 'agent-03' },
    })),
    {
      add: (change?: object) =>
        mac.addFile({ ...file, ...change }, `${MARK} content`),
      other: { path: 'other.txt' },
    },
  ];
};

/** From a page that has seen everything, unless it says something else. */
const say = async (mac: Mac, id: string, text: string, after?: number) =>
  mac.call('POST', `/api/conversations/${id}/messages`, {
    text: `${MARK} ${text}`,
    language: 'en-GB',
    after: after ?? (await mac.turnOf(id))?.id ?? 0,
  });
const untilAnswered = (mac: Mac, id: string, state = 'complete') =>
  vi.waitFor(async () => {
    expect((await mac.turnOf(id))?.state).toBe(state);
  }, 10_000);
/** The held answer has reached the disk, at least in part. */
const untilSaved = (mac: Mac, id: string) =>
  vi.waitFor(async () => {
    expect((await mac.turnOf(id))?.answer).toContain('middle');
  }, 10_000);

/** An office with something of every kind. */
async function createOffice() {
  const model = await createModel();
  const mac = await createMac(model);
  await mac.start();
  await mac.setUp();
  const things = createThings();
  for (const { add } of additions(mac, things)) {
    expect((await add()).status).toBeLessThan(300);
  }
  await mac.send('PATCH', `/api/agents/${SOPHIE}`, {
    version: 1,
    personality: `${MARK} and calm`,
    preferredLanguage: 'pt-BR',
  });
  await mac.call(
    'PUT',
    '/api/interface-settings',
    { 'office.brand': MARK },
    { 'content-type': 'text/plain' },
  );
  await untilTask(mac, things.done.id, 'completed');
  for (const [{ id }, text] of [
    [things.garden, 'Which flowers fit the budget?'],
    [things.house, 'Which tiles?'],
    [things.money, 'What is the budget?'],
    [things.garden, 'And trees?'],
  ] as const) {
    expect((await say(mac, id, text)).status).toBe(202);
    await untilAnswered(mac, id);
  }
  return { mac, model, things };
}

describe.concurrent('an ordinary restart', () => {
  it('changes nothing, and nothing that is sent again is added twice', async () => {
    const { mac, model, things } = await createOffice();
    const before = await mac.look();
    expect(before.tasks).toHaveLength(2);
    expect(before.memories.memories).toHaveLength(3);
    expect(before.conversations).toHaveLength(3);
    expect(before.files.files).toHaveLength(1);
    const asked = model.requests.length;
    await mac.stop();
    expectNothingReadable(mac);

    await mac.start();
    // The CEO is still signed in, and finds everything.
    expect(await mac.look()).toEqual(before);

    // As from a page that has never received its answer, several at once.
    for (const { add, other } of additions(mac, things)) {
      const again = await Promise.all([add(), add(), add()]);
      expect(again.map(({ status }) => status < 300)).toEqual([
        true,
        true,
        true,
      ]);
      // The same ID with something else is refused.
      expect((await add(other)).status).toBe(409);
    }
    // Messages too, also one that was followed by another one since.
    for (const [{ id }, text] of [
      [things.garden, 'Which flowers fit the budget?'],
      [things.money, 'What is the budget?'],
    ] as const) {
      const again = () => say(mac, id, text, 0);
      const answers = await Promise.all([again(), again(), again()]);
      expect(answers.map(({ status }) => status)).toEqual([202, 202, 202]);
      expect((await say(mac, id, 'Something else', 0)).status).toBe(409);
    }
    expect(await mac.look()).toEqual(before);
    expect(model.requests).toHaveLength(asked);

    // An older version can't overwrite what was changed before the restart.
    const change = { version: 1, personality: 'Other' };
    expect(
      (await mac.call('PATCH', `/api/agents/${SOPHIE}`, change)).status,
    ).toBe(409);

    // Private stays private, and each conversation has its own project.
    await say(mac, things.house.id, 'What is the budget?');
    await untilAnswered(mac, things.house.id);
    const request = model.requests.at(-1)!;
    expect(request).toContain('budget for everyone');
    expect(request).toContain('budget for the chosen ones');
    expect(request).toContain('project of house');
    expect(request).toContain('Which tiles?');
    expect(request).toContain('and calm');
    expect(request).not.toMatch(/only for Will|garden|flowers|money/);
    expect(mac.output()).not.toMatch(/could not|can't be read|missing/);
    await mac.stop();
  });

  it('keeps the CEO signed out, and the office paused', async () => {
    const mac = await createMac(await createModel());
    await mac.start();
    await mac.setUp();
    await mac.send('POST', PAUSE_PATH, {});
    await mac.send('POST', LOGOUT_PATH, {});
    await mac.kill();
    await mac.start();
    expect((await mac.call('GET', '/api/tasks')).status).toBe(401);
    // The password was saved, so nobody can choose another one.
    expect(mac.output().match(/Setup code/g)).toHaveLength(1);
    await mac.signIn();
    const [first] = await listen(mac);
    expect(first).toMatchObject({
      type: 'snapshot',
      control: { paused: true },
    });
    await mac.stop();
  });

  it('keeps open requests, and ends what was approved but not used', async () => {
    const mac = await createMac(await createModel());
    await mac.start();
    await mac.setUp();
    const open = async () => {
      const heard = await listen(mac);
      const [first] = heard;
      heard.close();
      if (first?.type !== 'snapshot') throw new Error('No snapshot');
      return first.approvals;
    };
    await mac.send('POST', `${APPROVALS_PATH}/test`, {});
    const [request] = await open();
    await mac.send('POST', `${APPROVALS_PATH}/${request!.id}/decision`, {
      decision: 'approve',
      digest: request!.digest,
    });
    await mac.send('POST', `${APPROVALS_PATH}/test`, {});
    const waiting = await open();
    expect(waiting).toHaveLength(1);
    await mac.kill();
    await mac.start();
    // With the time at which it ends, and every detail.
    expect(await open()).toEqual(waiting);
    await mac.stop();
    expect(auditOf(mac).filter((type) => type.startsWith('approval'))).toEqual([
      'approval-requested',
      'approval-approved',
      'approval-requested',
      'approval-cancelled',
    ]);
  });
});

/** Only the CEO does this with what was interrupted. */
async function startAgain(mac: Mac, id: string) {
  const { version } = await mac.taskOf(id);
  await mac.send('POST', `/api/tasks/${id}/start`, { version });
}

describe.concurrent('a protected file', () => {
  it('needs a new approval after a forced stop, and is read once for each', async () => {
    const model = await createModel();
    const mac = await createMac(model);
    await mac.start();
    await mac.setUp();
    const fileId = randomUUID();
    const added = await mac.addFile(
      {
        id: fileId,
        path: `${MARK}.txt`,
        area: 'security-logs',
        agentId: null,
        taskIds: [],
      },
      `${MARK} confidential log`,
    );
    expect(added.status).toBeLessThan(300);
    const task = {
      id: randomUUID(),
      title: 'Read the log',
      description: '',
      assigneeId: SOPHIE,
      priority: 'high',
      dueAt: null,
      language: 'en-GB',
      start: true,
      files: [fileId],
    };
    const asked = () =>
      model.requests.filter((body) => body.includes('confidential log')).length;
    const approve = async () => {
      await untilTask(mac, task.id, 'awaiting_approval');
      const heard = await listen(mac);
      const [first] = heard;
      heard.close();
      if (first?.type !== 'snapshot') throw new Error('No snapshot');
      const [request] = first.approvals;
      expect(request).toMatchObject({ taskId: task.id, tool: 'file.read' });
      await mac.send('POST', `${APPROVALS_PATH}/${request!.id}/decision`, {
        decision: 'approve',
        digest: request!.digest,
      });
    };
    await mac.send('POST', '/api/tasks', task);
    await untilTask(mac, task.id, 'awaiting_approval');
    expect(asked()).toBe(0);
    model.hold();
    await approve();
    await untilTask(mac, task.id, 'running');
    await vi.waitFor(() => {
      expect(asked()).toBe(1);
    }, 10_000);
    await mac.kill();
    await mac.start();
    await startAgain(mac, task.id);
    await untilTask(mac, task.id, 'awaiting_approval');
    expect(asked()).toBe(1);
    model.release();
    await approve();
    await untilTask(mac, task.id, 'completed');
    expect(asked()).toBe(2);
    // Saved a moment after the result.
    await wait(200);
    await mac.stop();
    expect(
      auditOf(mac).filter((type) => /^(approval|file)/.test(type)),
    ).toEqual([
      'approval-requested',
      'approval-approved',
      'approval-consumed',
      'file-read',
      'approval-finished',
      'approval-requested',
      'approval-approved',
      'approval-consumed',
      'file-read',
      'approval-finished',
    ]);
    expectNothingReadable(mac);
  });
});

describe.concurrent('a forced stop in the middle of the work', () => {
  it('loses nothing that was saved, and repeats nothing by itself', async () => {
    const { mac, model, things } = await createOffice();
    const before = await mac.look();
    model.hold();
    const { garden } = things;
    const seen = (await mac.turnOf(garden.id))!.id;
    await say(mac, garden.id, 'Count the trees');
    const waiting = { ...things.draft, id: randomUUID(), start: true };
    await mac.send('POST', '/api/tasks', waiting);
    await untilSaved(mac, garden.id);
    // Sent twice while it is answered.
    const repeat = () => say(mac, garden.id, 'Count the trees', seen);
    expect((await repeat()).status).toBe(202);
    expect((await say(mac, garden.id, 'Count the trees')).status).toBe(409);
    const page = await listen(mac);
    let asked = model.requests.length;
    await mac.kill();
    await page.closed;
    expectNothingReadable(mac);

    // The task was only waiting, and goes on. The answer is not repeated.
    await mac.start();
    const again = await listen(mac);
    expect(again[0]).toMatchObject({ type: 'snapshot' });
    expect(await mac.turnOf(garden.id)).toMatchObject({
      question: `${MARK} Count the trees`,
      answer: `${MARK} begin middle `,
      state: 'interrupted',
    });
    // The page never got its confirmation, and sends it once more.
    expect((await repeat()).status).toBe(202);
    await untilTask(mac, waiting.id, 'running');
    await vi.waitFor(() => {
      expect(model.requests).toHaveLength(asked + 1);
    }, 10_000);
    // Now a message waits behind the task.
    await say(mac, garden.id, 'Still there?');
    await untilAnswered(mac, garden.id, 'waiting');
    asked = model.requests.length;
    await mac.kill();

    model.release();
    await mac.start();
    expect((await mac.taskOf(waiting.id)).state).toBe('waiting_input');
    await startAgain(mac, waiting.id);
    await untilTask(mac, waiting.id, 'completed');
    expect(
      (await mac.json<TaskDetails>(`/api/tasks/${waiting.id}`)).executions.map(
        ({ attempt, state }) => [attempt, state],
      ),
    ).toEqual([
      [2, 'completed'],
      [1, 'interrupted'],
    ]);
    expect(await mac.turnOf(garden.id)).toMatchObject({
      question: `${MARK} Still there?`,
      answer: '',
      state: 'interrupted',
    });
    expect(model.requests).toHaveLength(asked + 1);

    // Everything else is as it was.
    const after = await mac.look();
    const others = (seen: typeof after) => ({
      ...seen,
      tasks: seen.tasks.filter(({ task }) => task.id !== waiting.id),
      conversations: seen.conversations.filter(({ id }) => id !== garden.id),
    });
    expect(others(after)).toEqual(others(before));
    expect(
      after.conversations.find(({ id }) => id === garden.id)?.turns.slice(0, 2),
    ).toEqual(before.conversations.find(({ id }) => id === garden.id)?.turns);
    // And the conversation goes on where it was.
    await say(mac, garden.id, 'Go on');
    await untilAnswered(mac, garden.id);
    expect(model.requests.at(-1)).toMatch(/flowers.*Count the trees.*Go on/s);
    await mac.stop();
  });

  it('ends the approval of a final report, and writes none by itself', async () => {
    const model = await createModel();
    const mac = await createMac(model);
    await mac.start();
    await mac.setUp();
    const { done } = createThings();
    const id = randomUUID();
    await mac.send('POST', '/api/tasks', { ...done, id, coordinate: true });
    const details = () => mac.json<TaskDetails>(`/api/tasks/${id}`);
    const until = (state: string) =>
      vi.waitFor(async () => {
        const found = await details();
        expect(found.task.state).toBe(state);
        return found;
      }, 10_000);
    const { plan } = await until('waiting_input');
    model.hold();
    await mac.send('POST', `/api/tasks/${id}/plan/accept`, {
      planId: plan!.id,
      parts: [0, 1],
    });
    const { parts = [] } = await until('waiting_dependency');
    // One part stays without a result.
    await mac.send('POST', `/api/tasks/${parts[1]!.id}/cancel`, {});
    model.release();
    const { task } = await until('waiting_input');
    model.hold();
    await mac.send('POST', `/api/tasks/${id}/report`, {
      version: task.version,
      partial: true,
      without: [],
      cancels: [],
    });
    await until('running');
    await mac.kill();
    model.release();
    await mac.start();
    const { task: stopped, executions } = await until('waiting_input');
    expect(stopped.problem).toBe('interrupted');
    expect(executions).toMatchObject([
      { kind: 'report', state: 'interrupted', report: { partial: true } },
      { kind: 'plan' },
    ]);
    const combine = (partial: boolean) =>
      mac.call('POST', `/api/tasks/${id}/report`, {
        version: stopped.version,
        partial,
        without: [],
        cancels: [],
      });
    expect((await combine(false)).status).toBe(409);
    expect((await combine(true)).ok).toBe(true);
    expect((await until('completed')).task.partial).toBe(true);
    await mac.stop();
  });

  it('keeps a plan, its acceptance and every part once', async () => {
    const model = await createModel();
    const mac = await createMac(model);
    await mac.start();
    await mac.setUp();
    const task = {
      ...createThings().done,
      id: randomUUID(),
      coordinate: true,
    };
    const { id } = task;
    await mac.send('POST', '/api/tasks', task);
    const details = () => mac.json<TaskDetails>(`/api/tasks/${id}`);
    const planned = await vi.waitFor(async () => {
      const found = await details();
      expect(found.task.plan).toBe('proposed');
      return found;
    }, 10_000);
    await mac.kill();
    model.hold();
    await mac.start();
    expect((await details()).plan).toEqual(planned.plan);
    const accept = () =>
      mac.send('POST', `/api/tasks/${id}/plan/accept`, {
        planId: planned.plan!.id,
        parts: [0, 1],
      });
    // Killed at once, while the first part is being written.
    await accept();
    await vi.waitFor(async () => {
      const { parts = [] } = await details();
      expect(parts.map(({ state }) => state)).toContain('running');
    }, 10_000);
    await mac.kill();
    model.release();
    await mac.start();
    await accept();
    const interrupted = (await details()).parts!.find(
      ({ problem }) => problem === 'interrupted',
    );
    await startAgain(mac, interrupted!.id);
    await vi.waitFor(async () => {
      const { task: whole, parts = [] } = await details();
      expect(parts.map(({ state }) => state)).toEqual([
        'completed',
        'completed',
      ]);
      // With the final report of both.
      expect(whole.state).toBe('completed');
    }, 10_000);
    const { tasks } = await mac.json<{ tasks: Task[] }>('/api/tasks');
    expect(tasks).toHaveLength(3);
    // The second one had to wait, and was given the text of the first one.
    const { parts: [first, second] = [], executions } = await details();
    expect(executions.map(({ kind }) => kind)).toEqual(['report', 'plan']);
    const [one, other] = await Promise.all(
      [first!, second!].map((part) =>
        mac.json<TaskDetails>(`/api/tasks/${part.id}`),
      ),
    );
    expect(one!.executions.map(({ state }) => state)).toEqual([
      'completed',
      'interrupted',
    ]);
    expect(other!.executions).toHaveLength(1);
    expect(other!.messages).toMatchObject([{ fromTaskId: first!.id }]);
    await mac.stop();
    for (const file of readdirSync(join(mac.base, 'database'))) {
      const content = readFileSync(join(mac.base, 'database', file));
      expect(content.includes(MARK), file).toBe(false);
    }
    expect(mac.output()).not.toContain(MARK);
  });

  it('is not caused by a second office on the same data', async () => {
    const { mac, model, things } = await createOffice();
    model.hold();
    const task = { ...things.draft, id: randomUUID(), start: true };
    await mac.send('POST', '/api/tasks', task);
    await untilTask(mac, task.id, 'running');
    await say(mac, things.garden.id, 'Count the trees');
    const asked = model.requests.length;
    const second = mac.launch();
    const [code] = (await once(second, 'exit')) as [number];
    expect(code).toBe(1);
    expect(mac.output()).toContain('Backend could not start');
    // The first one doesn't notice, and nothing is done twice.
    expect((await mac.turnOf(things.garden.id))?.state).toBe('waiting');
    model.release();
    await untilTask(mac, task.id, 'completed');
    await untilAnswered(mac, things.garden.id);
    const { executions } = await mac.json<TaskDetails>(`/api/tasks/${task.id}`);
    expect(executions.map(({ state }) => state)).toEqual(['completed']);
    expect(model.requests).toHaveLength(asked + 1);
    await mac.stop();
  });
});

describe.concurrent('restoring a backup', () => {
  /** Changes, adds or deletes something of every kind. */
  async function changeEverything(mac: Mac, things: Things) {
    const { garden, house, draft, file, privateMemory } = things;
    const later = createThings();
    await mac.send('DELETE', `/api/conversations/${garden.id}`);
    const { version } = await mac.json<Conversation>(
      `/api/conversations/${house.id}`,
    );
    await mac.send('PATCH', `/api/conversations/${house.id}`, {
      version,
      title: 'Later',
    });
    await mac.send('DELETE', `/api/memories/${privateMemory.id}`);
    await mac.send('DELETE', `/api/files/${file.id}`);
    await mac.send('POST', `/api/tasks/${draft.id}/cancel`, {});
    await mac.send('PATCH', `/api/agents/${SOPHIE}`, {
      version: 2,
      personality: 'Later',
    });
    for (const { add } of additions(mac, {
      ...later,
      file: { ...later.file, path: 'later.txt' },
    })) {
      expect((await add()).status).toBeLessThan(300);
    }
    await untilTask(mac, later.done.id, 'completed');
  }
  const restore = (mac: Mac, id: string) =>
    mac.call('POST', `/api/backups/${id}/restore`, { password: PASSWORD });
  const restored = (mac: Mac) =>
    mac.output().match(/A backup was restored/g)?.length ?? 0;
  const untilRestored = (mac: Mac, times = 1) =>
    vi.waitFor(async () => {
      expect(restored(mac)).toBe(times);
      expect(await mac.isUp()).toBe(true);
    }, 20_000);

  it('brings back everything of that moment, and starts nothing', async () => {
    const { mac, model, things } = await createOffice();
    const { garden, draft } = things;
    model.hold();
    await say(mac, garden.id, 'Count the trees');
    const waiting = { ...draft, id: randomUUID(), start: true };
    await mac.send('POST', '/api/tasks', waiting);
    await untilSaved(mac, garden.id);
    const then = await mac.look();
    const { id } = await mac.backUp();
    model.release();
    await untilTask(mac, waiting.id, 'completed');
    await changeEverything(mac, things);
    const asked = model.requests.length;

    expect(
      (
        await mac.call('POST', `/api/backups/${id}/restore`, {
          password: 'synthetic wrong',
        })
      ).status,
    ).toBe(401);
    expect((await restore(mac, id)).status).toBe(202);
    await untilRestored(mac);
    // Whoever was signed in signs in again.
    expect((await mac.call('GET', '/api/tasks')).status).toBe(401);
    await mac.signIn();
    const now = await mac.look();
    expect(now.agents).toEqual(then.agents);
    expect(now.memories).toEqual(then.memories);
    expect(now.files).toEqual(then.files);
    expect(now.contents).toEqual(then.contents);
    expect(now.settings).toEqual({ ...then.settings, restored: true });
    // What was in the middle at that moment waits for the CEO.
    expect(now.tasks.map(({ task }) => [task.id, task.state])).toEqual(
      then.tasks.map(({ task }) => [
        task.id,
        task.id === waiting.id ? 'waiting_input' : task.state,
      ]),
    );
    expect(now.conversations).toEqual(
      then.conversations.map((one) =>
        one.id === garden.id
          ? {
              ...one,
              turns: one.turns.map((turn) =>
                turn.question.includes('Count')
                  ? { ...turn, state: 'interrupted' }
                  : turn,
              ),
            }
          : one,
      ),
    );
    await wait(300);
    expect(model.requests).toHaveLength(asked);
    // The IDs of that time are known again.
    for (const { add } of additions(mac, things)) {
      expect((await add()).status).toBeLessThan(300);
    }
    expect((await mac.look()).tasks).toHaveLength(then.tasks.length);
    expectNothingReadable(mac);
    await mac.stop();
    // What happened after the backup is still known.
    expect(auditOf(mac)).toEqual(
      expect.arrayContaining([
        'password-set',
        'profile-changed',
        'password-refused',
        'backup-restored',
        'signed-in',
      ]),
    );
  });

  // In two halves, which run at the same time.
  it.each([{ delays: [0, 220, 270] }, { delays: [320, 400, undefined] }])(
    'happens completely or not at all: $delays',
    async ({ delays }) => {
      const { mac, things } = await createOffice();
      const { id } = await mac.backUp();
      const old = await mac.look();
      await changeEverything(mac, things);
      const present = await mac.look();
      await mac.stop();
      const saved = `${mac.base}-saved`;
      cpSync(mac.base, saved, { recursive: true });

      const seen: string[] = [];
      for (const delay of delays) {
        const times = restored(mac) + 1;
        rmSync(mac.base, { recursive: true });
        cpSync(saved, mac.base, { recursive: true });
        await mac.start();
        await mac.signIn();
        expect((await restore(mac, id)).status).toBe(202);
        if (delay === undefined) await untilRestored(mac, times);
        else await wait(delay);
        await mac.kill();
        await mac.start();
        await mac.signIn();
        const found = await mac.look();
        const isRestored =
          found.settings.values !== null &&
          found.conversations.some((one) => one.id === things.garden.id);
        seen.push(isRestored ? 'old' : 'present');
        expect(
          { ...found, settings: null },
          `after ${String(delay)} ms`,
        ).toEqual({
          ...(isRestored ? old : present),
          settings: null,
        });
        await mac.stop();
        const log = auditOf(mac);
        // The profile was changed a second time after the backup.
        expect(log.filter((type) => type === 'profile-changed')).toHaveLength(
          2,
        );
        expect(log.includes('backup-restored')).toBe(isRestored);
        expect(readdirSync(mac.base)).not.toContain('restore.json');
      }
      expect(seen).toHaveLength(3);
      // One without a delay was finished before.
      if (delays.at(-1) === undefined) expect(seen.at(-1)).toBe('old');
    },
  );

  it('works on another Mac with only the backup and the recovery key', async () => {
    const { mac, model, things } = await createOffice();
    await mac.stop();
    const recoveryKey = createRecoveryKey();
    saveRecoveryKey(
      join(mac.base, 'database'),
      createKeyFile(mac.keys),
      recoveryKey,
    );
    await mac.start();
    const before = await mac.look();
    const { id } = await mac.backUp();
    await mac.stop();

    const other = await createMac(model);
    const store = createKeyFile(other.keys);
    const path = join(mac.base, 'backups', id);
    const options = { base: other.base, path, store };
    await expect(prepareRestore(options)).rejects.toThrow();
    replaceData(other.base, await prepareRestore({ ...options, recoveryKey }), {
      keepAside: false,
    });
    // The first Mac is gone, and with it everything but the backup.
    rmSync(mac.base, { recursive: true });
    rmSync(mac.keys);
    await other.start();
    await other.signIn();
    expect(await other.look()).toEqual({
      ...before,
      settings: { ...before.settings, restored: true },
    });
    await say(other, things.garden.id, 'Go on');
    await untilAnswered(other, things.garden.id);
    expect(model.requests.at(-1)).toMatch(/flowers.*trees.*Go on/s);
    expectNothingReadable(other);
    await other.stop();
  });
});
