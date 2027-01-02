import {
  FIGURES_PATH,
  INITIAL_TEAM,
  isFigures,
  TASKS_PATH,
  totalOf,
  type Figures,
  type NewTask,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createOldRoster } from '../testPermissions.ts';
import type { AiJob, AiResult } from '../ai/ai.ts';
import { AiError } from '../ai/provider.ts';
import { openDatabase, type Storage } from '../storage/database.ts';
import { createKeyMemory } from '../storage/keychain.ts';
import { MIGRATIONS, resultPlace, taskPlace } from '../storage/migrations.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import {
  TEST_ORIGIN,
  expectError,
  openTestStorage,
  startTestOffice,
} from '../testing.ts';
import { createFigures } from './figures.ts';
import { processorTime } from '../testTime.ts';

const [SOPHIE, WILL] = INITIAL_TEAM.employees.map(({ id }) => id) as [
  string,
  string,
];
const NONE = {
  completed: 0,
  failed: 0,
  cancelled: 0,
  taskRequests: 0,
  chatRequests: 0,
  memoryRequests: 0,
  meetingRequests: 0,
  unanswered: 0,
  workingMs: 0,
  characters: 0,
  unknown: 0,
  simulated: 0,
};

const open: Storage[] = [];
afterEach(() => {
  for (const { database } of open.splice(0)) database.close();
});

function setUp() {
  const storage = openTestStorage();
  open.push(storage);
  const clock = { now: 1_000 };
  const problems: string[] = [];
  const onChange = vi.fn();
  const now = () => clock.now;
  const figures = createFigures({
    storage,
    roster: createRoster(storage),
    onChange,
    now,
    onProblem: (problem) => problems.push(problem),
  });
  const tasks = createTaskStore(storage, { now, onProblem: () => {} });
  const add = (change: Partial<NewTask> = {}) => {
    const id = randomUUID();
    tasks.add({
      id,
      title: 'Synthetic',
      description: '',
      assigneeId: SOPHIE,
      priority: 'medium',
      dueAt: null,
      language: 'en-GB',
      start: true,
      ...change,
    });
    return id;
  };
  const of = (agentId: string, since = 0) => {
    const { agentId: found, ...own } = figures
      .since(since)
      .employees.find((one) => one.agentId === agentId)!;
    expect(found).toBe(agentId);
    return own;
  };
  /** An answer that takes 500 ms, and writes this text. */
  const answer =
    (text: string, result: Partial<AiResult> | Error = {}) =>
    (job: AiJob): Promise<AiResult> => {
      job.onStart?.(TEST_ORIGIN);
      clock.now += 500;
      job.onText?.(text);
      return result instanceof Error
        ? Promise.reject(result)
        : Promise.resolve({
            complete: true,
            simulated: false,
            ...result,
            text,
          } as AiResult);
    };
  return {
    storage,
    clock,
    figures,
    tasks,
    problems,
    onChange,
    add,
    of,
    answer,
  };
}

const job = (agentId: string, taskId?: string): AiJob => ({
  agentId,
  activity: taskId ? 'task' : 'conversation',
  messages: [],
  ...(taskId && { taskId }),
});

describe('figures', () => {
  it('are zero for everyone at first, and valid', () => {
    const { figures } = setUp();
    const all = figures.since(0);
    expect(isFigures(all)).toBe(true);
    expect(all.employees.map(({ agentId }) => agentId)).toEqual(
      INITIAL_TEAM.employees.map(({ id }) => id),
    );
    expect(totalOf(all.employees)).toEqual(NONE);
  });

  it('count requests, their time and their text, by employee', async () => {
    const { figures, onChange, of, answer } = setUp();
    await figures.measure(answer('12345'))(job(SOPHIE, randomUUID()));
    await figures.measure(answer('123'))(job(SOPHIE));
    await figures.measure(answer('Test', { simulated: true }))(job(WILL));
    expect(of(SOPHIE)).toEqual({
      ...NONE,
      taskRequests: 1,
      chatRequests: 1,
      workingMs: 1_000,
      characters: 8,
    });
    expect(of(WILL)).toMatchObject({ chatRequests: 1, simulated: 1 });
    // At the start and at the end of each.
    expect(onChange).toHaveBeenCalledTimes(6);
  });

  it('say which had no complete answer, and keep what was written', async () => {
    const { figures, of, answer } = setUp();
    await figures.measure(answer('12', { complete: false }))(job(SOPHIE));
    for (const error of [new AiError('cancelled'), new AiError('timeout')]) {
      await expect(
        figures.measure(answer('345', error))(job(SOPHIE)),
      ).rejects.toBe(error);
    }
    expect(of(SOPHIE)).toMatchObject({
      chatRequests: 3,
      unanswered: 3,
      characters: 8,
      unknown: 0,
    });
  });

  it('count nothing that never reached the AI', async () => {
    const { figures, of } = setUp();
    const refused = figures.measure(() =>
      Promise.reject(new AiError('queue_full')),
    );
    await expect(refused(job(SOPHIE))).rejects.toThrow();
    const controller = new AbortController();
    const withdrawn = figures.measure(({ onStart }) => {
      onStart?.(TEST_ORIGIN);
      return Promise.reject(new AiError('cancelled'));
    });
    await expect(
      withdrawn({
        ...job(SOPHIE),
        signal: controller.signal,
        onStart: () => {
          controller.abort();
        },
      }),
    ).rejects.toThrow();
    expect(of(SOPHIE)).toEqual(NONE);
  });

  it('never stop the work that they count', async () => {
    const { storage, figures, problems, answer } = setUp();
    storage.database.exec('DROP TABLE ai_requests');
    const { text } = await figures.measure(answer('Yes'))(job(SOPHIE));
    expect(text).toBe('Yes');
    expect(problems.join()).not.toContain('Yes');
    expect(problems.length).toBeGreaterThan(0);
  });

  it('leave the time and text of an interrupted request unknown', async () => {
    const { storage, figures, of } = setUp();
    void figures.measure((one) => {
      one.onStart?.(TEST_ORIGIN);
      one.onText?.('Half');
      return new Promise(() => {});
    })(job(SOPHIE));
    // Still running, so nothing is unknown yet.
    expect(of(SOPHIE)).toEqual({ ...NONE, chatRequests: 1, simulated: 1 });
    figures.stop();
    const next = createFigures({
      storage,
      roster: createRoster(storage),
      onChange: () => {},
    });
    next.start();
    expect(of(SOPHIE)).toEqual({
      ...NONE,
      chatRequests: 1,
      unanswered: 1,
      unknown: 1,
      simulated: 1,
    });
    await Promise.resolve();
  });

  it('count each task once, in the state it has now', () => {
    const { tasks, clock, of, add } = setUp();
    const again = add();
    tasks.finish(tasks.begin(again, true)!, 'failed', { problem: 'failed' });
    expect(of(SOPHIE)).toMatchObject({ completed: 0, failed: 1 });
    tasks.enqueue(again, tasks.find(again)!.version);
    expect(of(SOPHIE)).toMatchObject({ completed: 0, failed: 0 });
    tasks.finish(tasks.begin(again, true)!, 'completed', { result: 'Done' });
    tasks.cancel(add({ start: false }));
    add();
    expect(of(SOPHIE)).toMatchObject({ completed: 1, failed: 0, cancelled: 1 });
    expect(clock.now).toBe(1_000);
  });

  it('keep the employee and the day of a failure after a change', () => {
    const { tasks, clock, of, add } = setUp();
    const id = add();
    tasks.finish(tasks.begin(id, true)!, 'failed', { problem: 'failed' });
    clock.now = 5_000;
    const { version } = tasks.find(id)!;
    tasks.change(id, { version, assigneeId: WILL });
    expect(of(SOPHIE).failed).toBe(1);
    expect(of(WILL).failed).toBe(0);
    expect(of(SOPHIE, 1_000).failed).toBe(1);
    expect(of(SOPHIE, 1_001).failed).toBe(0);
  });

  it('belong to the period in which a request began', async () => {
    const { figures, of, answer } = setUp();
    await figures.measure(answer('Yes'))(job(SOPHIE));
    expect(of(SOPHIE, 1_000).chatRequests).toBe(1);
    expect(of(SOPHIE, 1_001).chatRequests).toBe(0);
  });

  it('are quick with many records', () => {
    const { storage, figures } = setUp();
    const rows = 50_000;
    storage.database.exec(`
      WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${String(rows)})
      INSERT INTO ai_requests (id, agent_id, purpose, status, started_at,
        ended_at, characters, simulated) SELECT printf('%036d', i), '${SOPHIE}', 'task',
        'completed', i, i + 10, 5, 0 FROM n`);
    const count = () => totalOf(figures.since(0).employees);
    expect(processorTime(count)).toBeLessThan(1_000);
    expect(count()).toMatchObject({
      taskRequests: rows,
      workingMs: rows * 10,
    });
  });
});

describe('upgrade', () => {
  let folder: string;
  afterEach(() => {
    rmSync(folder, { recursive: true });
  });

  it('carries earlier attempts over, and invents nothing', () => {
    folder = mkdtempSync(join(tmpdir(), 'office-test-'));
    const keys = createKeyMemory();
    const before = openDatabase(folder, keys, MIGRATIONS.slice(0, 5));
    createOldRoster(before);
    const { database, cipher } = before;
    const addTask = (state: string, updatedAt: number) => {
      const id = randomUUID();
      database
        .prepare(
          `INSERT INTO tasks (id, created_by, assigned_agent_id, title,
             description, language, priority, status, version, created_at,
             updated_at) VALUES (?, 'ceo', ?, ?, ?, 'en-GB', 'low', ?, 1, 1, ?)`,
        )
        .run(
          id,
          SOPHIE,
          cipher.seal(taskPlace(id, 'title'), 'Old'),
          cipher.seal(taskPlace(id, 'description'), ''),
          state,
          updatedAt,
        );
      return id;
    };
    const attempt = (
      taskId: string,
      number: number,
      status: string,
      ended: number | null,
      text?: string,
      problem?: string,
      damaged = false,
    ) => {
      const id = randomUUID();
      const sealed = text && cipher.seal(resultPlace(id), text);
      if (damaged && typeof sealed === 'object')
        sealed[sealed.length - 1]! ^= 1;
      database
        .prepare(
          `INSERT INTO task_executions (id, task_id, agent_id, attempt, status,
             repeatable, started_at, ended_at, problem, result, simulated)
           VALUES (?, ?, ?, ?, ?, 1, 100, ?, ?, ?, 0)`,
        )
        .run(
          id,
          taskId,
          SOPHIE,
          number,
          status,
          ended,
          problem ?? null,
          sealed || null,
        );
    };
    const done = addTask('completed', 900);
    attempt(done, 1, 'interrupted', 700, undefined, 'interrupted');
    // The clock was put back meanwhile.
    attempt(done, 2, 'completed', 50, 'Olá você');
    const damaged = addTask('completed', 900);
    attempt(damaged, 1, 'completed', 300, 'Broken', undefined, true);
    const failed = addTask('failed', 900);
    attempt(failed, 1, 'failed', 400, undefined, 'timeout');
    const off = addTask('failed', 900);
    attempt(off, 1, 'failed', 100, undefined, 'disabled');
    attempt(addTask('running', 100), 1, 'running', null);
    addTask('cancelled', 800);
    addTask('draft', 1);
    database.close();

    const after = openDatabase(folder, keys);
    const figures = createFigures({
      storage: after,
      roster: createRoster(after),
      onChange: () => {},
    });
    figures.start();
    expect(totalOf(figures.since(0).employees)).toEqual({
      ...NONE,
      completed: 2,
      failed: 2,
      cancelled: 1,
      taskRequests: 5,
      unanswered: 3,
      workingMs: 200 + 300,
      characters: 'Olá você'.length,
      // Interrupted twice, damaged, and stopped without a kept text.
      unknown: 4,
    });
    expect(
      after.database
        .prepare('SELECT ended_at FROM tasks ORDER BY rowid')
        .all()
        .map((row) => row.ended_at),
    ).toEqual([50, 300, 400, 100, null, 800, null]);
    after.database.close();
  });
});

describe('figures in the API', () => {
  let office: Awaited<ReturnType<typeof startTestOffice>>;
  afterEach(() => office.stop());

  it('need a session and a valid time', async () => {
    office = await startTestOffice();
    const url = office.baseUrl + FIGURES_PATH;
    await expectError(await fetch(`${url}?since=0`), 401, 'not_authenticated');
    const headers = await office.setUp();
    for (const query of [
      '',
      '?since=',
      '?since=-1',
      '?since=1.5',
      '?since=x',
      '?since=0&since=1',
      '?since[a]=1',
      '?since=0&agent=agent-01',
      `?since=${'9'.repeat(16)}`,
      '?since=0%20OR%201=1',
    ]) {
      await expectError(
        await fetch(url + query, { headers }),
        400,
        'invalid_request',
      );
    }
    await expectError(
      await office.post(FIGURES_PATH, {}, headers),
      404,
      'not_found',
    );
  });

  it('match a real task, without any of its words', async () => {
    office = await startTestOffice();
    const headers = await office.setUp();
    const response = await office.post(
      TASKS_PATH,
      {
        id: randomUUID(),
        title: 'Secret title',
        description: '',
        assigneeId: WILL,
        priority: 'low',
        dueAt: null,
        language: 'en-GB',
        start: true,
      },
      headers,
    );
    expect(response.status).toBe(200);
    await vi.waitFor(async () => {
      const answer = await fetch(`${office.baseUrl}${FIGURES_PATH}?since=0`, {
        headers,
      });
      const text = await answer.text();
      const figures = JSON.parse(text) as Figures;
      expect(isFigures(figures)).toBe(true);
      expect(
        figures.employees.find(({ agentId }) => agentId === WILL),
      ).toMatchObject({ completed: 1, taskRequests: 1, simulated: 1 });
      expect(text).not.toContain('Secret');
    }, 10_000);
  });
});
