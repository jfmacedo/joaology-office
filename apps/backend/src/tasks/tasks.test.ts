import {
  INITIAL_TEAM,
  isTask,
  isTaskDetails,
  type LiveEvent,
  type NewTask,
  type Task,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import type { AiJob, AiResult } from '../ai/ai.ts';
import { AiError } from '../ai/provider.ts';
import { createQueue } from '../ai/queue.ts';
import { createGateway } from '../security/gateway.ts';
import type { Storage } from '../storage/database.ts';
import { TEST_ORIGIN, openTestStorage } from '../testing.ts';
import { createTasks } from './tasks.ts';

const [SOPHIE, WILL, JULIA] = INITIAL_TEAM.employees.map(({ id }) => id) as [
  string,
  string,
  string,
];

interface Request {
  job: AiJob;
  answer: (text: string, complete?: boolean) => void;
  refuse: (error: unknown) => void;
}

/** The real queue, with a model whose answers the test decides. */
function createFakeAi() {
  const queue = createQueue({ stopMs: 20 });
  const requests: Request[] = [];
  const lane = { id: 'test', limit: 1 };
  const own: { fail?: AiError } = {};
  return Object.assign(own, {
    requests,
    queue: queue.entries,
    onQueueChange: queue.onChange,
    pause: queue.pause,
    resume: queue.resume,
    generate: (job: AiJob) => {
      if (own.fail) return Promise.reject(own.fail);
      return queue.run(
        {
          ...job,
          lane,
          onStart: () => {
            job.onStart?.(TEST_ORIGIN);
          },
        },
        (_onWriting, signal) =>
          new Promise<AiResult>((resolve, reject) => {
            signal.addEventListener('abort', () => {
              reject(signal.reason as AiError);
            });
            requests.push({
              job,
              answer: (text, complete = true) => {
                resolve({
                  text,
                  complete,
                  ...TEST_ORIGIN,
                } as AiResult);
              },
              refuse: reject,
            });
          }),
      );
    },
  });
}

const newTask = (change: Partial<NewTask> = {}): NewTask => ({
  id: randomUUID(),
  title: 'Plan the week',
  description: 'With one free evening.',
  assigneeId: SOPHIE,
  priority: 'medium',
  dueAt: null,
  language: 'en-GB',
  start: true,
  ...change,
});

const settle = async () => {
  for (let turn = 0; turn < 6; turn++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

const opened: ReturnType<typeof createTasks>[] = [];
afterEach(() => {
  for (const tasks of opened.splice(0)) tasks.stop();
});

/** A backend. With the storage of another one, it is the next start. */
function openOffice(storage: Storage = openTestStorage(), paused = false) {
  const ai = createFakeAi();
  const control = { paused };
  const clock = { now: 1_000 };
  const events: LiveEvent[] = [];
  const problems: string[] = [];
  const roster = createRoster(storage);
  const tasks = createTasks({
    storage,
    ai,
    roster,
    gateway: createGateway({
      team: roster.team,
      policy: { get: roster.grantsOf },
    }),
    live: {
      publish: (event) => events.push(event),
      add: (activity) => {
        const id = String(events.length);
        events.push({ type: 'activity', activity: { id, at: 1, ...activity } });
      },
    },
    isPaused: () => control.paused,
    now: () => clock.now++,
    onProblem: (problem) => problems.push(problem),
  });
  opened.push(tasks);
  tasks.start();
  const add = (change: Partial<NewTask> = {}): Task => {
    const task = tasks.add(newTask(change));
    if (typeof task === 'string') throw new Error(task);
    return task;
  };
  return {
    storage,
    ai,
    tasks,
    events,
    problems,
    add,
    of: (id: string) => tasks.details(id)!,
    stateOf: (id: string) => tasks.details(id)!.task.state,
    attempts: (id: string) =>
      tasks.details(id)!.executions.map(({ state }) => state),
    happened: () =>
      events.flatMap((event) =>
        event.type === 'activity' ? [event.activity.event] : [],
      ),
    pause: () => {
      control.paused = true;
      ai.pause();
      tasks.hold();
    },
    resume: () => {
      control.paused = false;
      ai.resume();
    },
  };
}

/** Ends like a crash: nothing else is saved. */
const crash = ({ tasks, storage }: ReturnType<typeof openOffice>) => {
  tasks.stop();
  return storage;
};

describe('a task', () => {
  it('is saved, carried out and keeps its result', async () => {
    const office = openOffice();
    const { id } = office.add();
    expect(office.stateOf(id)).toBe('queued');
    await settle();
    expect(office.stateOf(id)).toBe('running');
    expect(office.ai.queue()).toEqual([
      { agentId: SOPHIE, taskId: id, state: 'reading' },
    ]);
    const { messages } = office.ai.requests[0]!.job;
    expect(messages[0]?.content).toContain('Sophie');
    expect(messages[1]?.content).toContain('Plan the week\n\nWith one free');
    office.ai.requests[0]!.answer('Monday: rest.');
    await settle();
    const details = office.of(id);
    expect(isTaskDetails(details)).toBe(true);
    expect(details.task.state).toBe('completed');
    expect(details.executions).toMatchObject([
      {
        attempt: 1,
        agentId: SOPHIE,
        state: 'completed',
        result: 'Monday: rest.',
        model: 'test:1',
        simulated: true,
      },
    ]);
    expect(office.happened()).toEqual([
      'task-queued',
      'task-started',
      'task-completed',
    ]);
  });

  it('keeps which model was chosen for every attempt, however it ends', async () => {
    const office = openOffice();
    const { id } = office.add();
    const again = () => {
      office.tasks.enqueue(id, office.of(id).task.version);
      return settle();
    };
    await settle();
    // While it runs, and so also if the office is killed.
    expect(office.of(id).executions[0]).toMatchObject({
      state: 'running',
      ...TEST_ORIGIN,
    });
    office.ai.requests[0]!.refuse(new AiError('timeout'));
    await settle();
    await again();
    office.ai.requests[1]!.answer('');
    await settle();
    await again();
    office.tasks.cancel(id);
    await settle();
    await again();
    const next = openOffice(crash(office));
    const { executions } = next.of(id);
    expect(executions.map(({ state }) => state)).toEqual([
      'interrupted',
      'cancelled',
      'failed',
      'failed',
    ]);
    for (const one of executions) expect(one).toMatchObject(TEST_ORIGIN);
  });

  it('keeps the chosen model also if the request never started', async () => {
    const office = openOffice();
    office.ai.fail = Object.assign(new AiError('timeout'), {
      origin: TEST_ORIGIN,
    });
    const first = office.add();
    await settle();
    expect(office.of(first.id).executions).toMatchObject([
      { state: 'failed', problem: 'timeout', ...TEST_ORIGIN },
    ]);
    // Nothing is invented if none could be chosen.
    office.ai.fail = new AiError('model_missing');
    const second = office.add();
    await settle();
    const [attempt] = office.of(second.id).executions;
    expect(attempt).toMatchObject({ problem: 'model_missing' });
    expect(attempt).not.toHaveProperty('model');
    expect(attempt).not.toHaveProperty('provider');
  });

  it('asks for the model that was chosen for it', async () => {
    const office = openOffice();
    const model = { provider: 'test', model: 'special:1' };
    const { id } = office.add({ model });
    await settle();
    expect(office.ai.requests[0]!.job).toMatchObject({
      activity: 'task',
      taskModel: model,
    });
    office.ai.requests[0]!.refuse(new AiError('failed'));
    await settle();
    const { version } = office.of(id).task;
    // Another change keeps it, and null takes it away.
    office.tasks.change(id, { version, title: 'Other' });
    expect(office.of(id).task.model).toEqual(model);
    office.tasks.change(id, { version: version + 1, model: null });
    expect(office.of(id).task.model).toBeUndefined();
  });

  it('is never reported before it is saved, and never with its words', async () => {
    const office = openOffice();
    const { id } = office.add({ title: 'Secret plan' });
    await settle();
    office.ai.requests[0]!.answer('Secret result');
    await settle();
    const activity = office.events.filter(({ type }) => type === 'activity');
    expect(JSON.stringify(activity)).not.toContain('Secret');
    expect(JSON.stringify(office.events)).not.toContain('Secret result');
    const versions = office.events.flatMap((event) =>
      event.type === 'task' ? [event.task] : [],
    );
    expect(versions.every(isTask)).toBe(true);
    expect(versions.map(({ version }) => version)).toEqual([1, 2, 3]);
    expect(versions.at(-1)).toEqual(office.of(id).task);
  });

  it('stays a draft until the CEO starts it', async () => {
    const office = openOffice();
    const draft = office.add({ start: false });
    await settle();
    expect(office.ai.requests).toHaveLength(0);
    expect(office.tasks.enqueue(draft.id, draft.version)).toMatchObject({
      state: 'queued',
    });
    await settle();
    expect(office.stateOf(draft.id)).toBe('running');
  });

  it('can be changed until it runs, and uses the new text', async () => {
    const office = openOffice();
    const first = office.add();
    const second = office.add({ assigneeId: WILL });
    await settle();
    const changed = office.tasks.change(second.id, {
      version: second.version,
      title: 'Another plan',
      assigneeId: JULIA,
      dueAt: 5_000,
    });
    expect(changed).toMatchObject({ assigneeId: JULIA, dueAt: 5_000 });
    // Based on what another window has already changed.
    expect(
      office.tasks.change(second.id, { version: second.version, title: 'x' }),
    ).toBe('outdated');
    const running = office.of(first.id).task;
    expect(
      office.tasks.change(first.id, { version: running.version, title: 'x' }),
    ).toBe('outdated');
    office.ai.requests[0]!.answer('Done');
    await settle();
    const { job } = office.ai.requests[1]!;
    expect(job.agentId).toBe(JULIA);
    expect(job.messages[1]?.content).toContain('Another plan');
    expect(office.of(second.id).executions[0]?.agentId).toBe(JULIA);
  });

  it('uses the new text also if it already waited for the AI', async () => {
    const office = openOffice();
    void office.ai
      .generate({ agentId: WILL, activity: 'task', messages: [] })
      .catch(() => {});
    const task = office.add();
    await settle();
    expect(office.ai.queue()).toHaveLength(2);
    expect(office.stateOf(task.id)).toBe('queued');
    office.tasks.change(task.id, { version: task.version, title: 'New text' });
    await settle();
    office.ai.requests[0]!.answer('Hello');
    await settle();
    expect(office.ai.requests).toHaveLength(2);
    expect(office.ai.requests[1]!.job.messages[1]?.content).toContain('New te');
    expect(office.attempts(task.id)).toEqual(['running']);
  });

  it.each([
    ['an empty answer', '  ', true, 'failed', false],
    ['a cut off answer', 'Monday: re', false, 'cut_off', true],
  ])(
    'is not completed by %s',
    async (_name, text, complete, problem, isKept) => {
      const office = openOffice();
      const { id } = office.add();
      await settle();
      office.ai.requests[0]!.answer(text, complete);
      await settle();
      const { task, executions } = office.of(id);
      expect(task).toMatchObject({ state: 'failed', problem });
      expect(executions[0]).toMatchObject({ state: 'failed', problem });
      expect(executions[0]?.result).toBe(isKept ? text : undefined);
    },
  );

  it('fails with its reason, is not repeated by itself, and can be', async () => {
    const office = openOffice();
    const { id } = office.add();
    const other = office.add({ assigneeId: WILL });
    await settle();
    office.ai.requests[0]!.refuse(new AiError('timeout'));
    await settle();
    expect(office.of(id).task).toMatchObject({
      state: 'failed',
      problem: 'timeout',
    });
    // The next one starts.
    expect(office.ai.requests).toHaveLength(2);
    office.ai.requests[1]!.answer('Done');
    await settle();
    expect(office.stateOf(other.id)).toBe('completed');
    expect(office.ai.requests).toHaveLength(2);
    office.tasks.enqueue(id, office.of(id).task.version);
    await settle();
    expect(office.of(id).task.problem).toBeUndefined();
    office.ai.requests[2]!.answer('Done');
    await settle();
    expect(office.attempts(id)).toEqual(['completed', 'failed']);
  });

  it('fails with its reason also if the AI refuses it at once', async () => {
    const office = openOffice();
    office.ai.generate = () => Promise.reject(new AiError('disabled'));
    const { id } = office.add();
    await settle();
    expect(office.of(id)).toMatchObject({
      task: { state: 'failed', problem: 'disabled' },
      executions: [{ state: 'failed', problem: 'disabled' }],
    });
  });

  it('can be cancelled while it waits or runs, and a late answer is ignored', async () => {
    const office = openOffice();
    const running = office.add();
    const waiting = office.add({ assigneeId: WILL });
    await settle();
    expect(office.tasks.cancel(waiting.id)).toMatchObject({
      state: 'cancelled',
    });
    expect(office.tasks.cancel(running.id)).toMatchObject({
      state: 'cancelled',
    });
    office.ai.requests[0]!.answer('Too late');
    await settle();
    const { task, executions } = office.of(running.id);
    expect(task.state).toBe('cancelled');
    expect(executions).toHaveLength(1);
    expect(executions[0]).toMatchObject({ state: 'cancelled' });
    expect(executions[0]?.result).toBeUndefined();
    expect(office.of(waiting.id).executions).toEqual([]);
    expect(office.tasks.cancel(running.id)).toBe('outdated');
    expect(office.ai.requests).toHaveLength(1);
  });
});

describe('nothing runs twice', () => {
  it('adds a task once, however often it is sent', async () => {
    const office = openOffice();
    const task = newTask();
    office.tasks.add(task);
    office.tasks.add(task);
    await settle();
    office.tasks.add(task);
    expect(office.tasks.add({ ...task, title: 'Other' })).toBe('outdated');
    expect(office.tasks.list()).toHaveLength(1);
    expect(office.ai.requests).toHaveLength(1);
    expect(office.happened()).toEqual(['task-queued', 'task-started']);
  });

  it('starts it once from two windows, and never after it is completed', async () => {
    const office = openOffice();
    const { id, version } = office.add({ start: false });
    expect(office.tasks.enqueue(id, version)).toMatchObject({ id });
    expect(office.tasks.enqueue(id, version)).toBe('outdated');
    await settle();
    const running = office.of(id).task.version;
    expect(office.tasks.enqueue(id, running)).toBe('outdated');
    office.ai.requests[0]!.answer('Done');
    await settle();
    expect(office.tasks.enqueue(id, office.of(id).task.version)).toBe(
      'outdated',
    );
    expect(office.tasks.cancel(id)).toBe('outdated');
    expect(office.ai.requests).toHaveLength(1);
  });

  it('lets the database refuse a second attempt', async () => {
    const { storage, add } = openOffice();
    const { id } = add();
    const other = add({ start: false });
    await settle();
    const insert = (taskId: string, agentId: string) => () => {
      storage.database
        .prepare(
          `INSERT INTO task_executions (id, task_id, agent_id, attempt, status,
             repeatable, started_at)
           VALUES (?, ?, ?, 9, 'running', 1, 1)`,
        )
        .run(randomUUID(), taskId, agentId);
    };
    expect(insert(id, WILL)).toThrow('UNIQUE');
    expect(insert(other.id, SOPHIE)).toThrow('UNIQUE');
    expect(() => {
      storage.database.exec("UPDATE task_executions SET status = 'completed'");
    }).toThrow('CHECK');
  });

  it('runs one after the other, the important ones first', async () => {
    const office = openOffice();
    office.add({ title: 'First' });
    office.add({ title: 'Low', priority: 'low' });
    office.add({ title: 'High', priority: 'high', assigneeId: WILL });
    const order: string[] = [];
    for (let turn = 0; turn < 3; turn++) {
      await settle();
      expect(office.ai.queue()).toHaveLength(1);
      const { job, answer } = office.ai.requests[turn]!;
      order.push(office.of(job.taskId!).task.title);
      answer('Done');
    }
    expect(order).toEqual(['High', 'First', 'Low']);
  });

  it('waits for an employee in a conversation, and lets others go on', async () => {
    const office = openOffice();
    void office.ai.generate({
      agentId: SOPHIE,
      activity: 'task',
      messages: [],
    });
    const waits = office.add({ priority: 'high' });
    const goes = office.add({ assigneeId: WILL });
    await settle();
    office.ai.requests[0]!.answer('Hello');
    await settle();
    expect(office.ai.requests[1]!.job.taskId).toBe(goes.id);
    expect(office.stateOf(waits.id)).toBe('queued');
    office.ai.requests[1]!.answer('Done');
    await settle();
    expect(office.stateOf(waits.id)).toBe('running');
  });
});

describe('the emergency pause', () => {
  it('stops everything, and resuming starts nothing again', async () => {
    const office = openOffice();
    const running = office.add();
    const queued = office.add({ assigneeId: WILL });
    const draft = office.add({ start: false });
    await settle();
    office.pause();
    for (const { id } of [running, queued]) {
      expect(office.of(id).task).toMatchObject({
        state: 'waiting_input',
        problem: 'paused',
      });
    }
    expect(office.stateOf(draft.id)).toBe('draft');
    expect(office.attempts(running.id)).toEqual(['cancelled']);
    expect(office.tasks.add(newTask())).toBe('office_paused');
    expect(office.tasks.enqueue(draft.id, draft.version)).toBe('office_paused');
    expect(office.tasks.add(newTask({ start: false }))).toMatchObject({
      state: 'draft',
    });
    await settle();
    office.resume();
    office.add({ assigneeId: JULIA });
    await settle();
    // Only the new one.
    expect(office.ai.requests).toHaveLength(2);
    expect(office.ai.requests[1]!.job.agentId).toBe(JULIA);
    office.ai.requests[1]!.answer('Done');
    await settle();
    expect(office.stateOf(running.id)).toBe('waiting_input');
    office.tasks.enqueue(running.id, office.of(running.id).task.version);
    await settle();
    expect(office.stateOf(running.id)).toBe('running');
  });

  it('works even if the tasks cannot be saved', async () => {
    const office = openOffice();
    office.add();
    await settle();
    office.storage.database.exec('PRAGMA query_only = ON');
    expect(office.pause).not.toThrow();
    await settle();
    expect(office.ai.queue()).toEqual([]);
    expect(office.problems).not.toEqual([]);
    office.storage.database.exec('PRAGMA query_only = OFF');
  });
});

describe('after a restart', () => {
  it('goes on with waiting tasks, and repeats an interrupted text once', async () => {
    const before = openOffice();
    const running = before.add();
    const queued = before.add({ assigneeId: WILL });
    const draft = before.add({ start: false });
    await settle();
    const storage = crash(before);
    before.ai.requests[0]!.answer('Too late');
    await settle();

    const after = openOffice(storage);
    expect(after.of(running.id).task).toMatchObject({
      state: 'queued',
      problem: 'interrupted',
    });
    expect(after.attempts(running.id)).toEqual(['interrupted']);
    expect(after.happened()).toEqual(['task-recovered']);
    await settle();
    // It was first, and keeps its place.
    expect(after.ai.requests[0]!.job.taskId).toBe(running.id);
    after.ai.requests[0]!.answer('Done');
    await settle();
    after.ai.requests[1]!.answer('Done');
    await settle();
    expect(after.attempts(running.id)).toEqual(['completed', 'interrupted']);
    expect(after.attempts(queued.id)).toEqual(['completed']);
    expect(after.stateOf(draft.id)).toBe('draft');
    expect(after.ai.requests).toHaveLength(2);
  });

  it('asks the CEO after the second interruption', async () => {
    const first = openOffice();
    const { id } = first.add();
    await settle();
    const second = openOffice(crash(first));
    await settle();
    expect(second.stateOf(id)).toBe('running');
    const third = openOffice(crash(second));
    await settle();
    expect(third.of(id).task).toMatchObject({
      state: 'waiting_input',
      problem: 'interrupted',
    });
    expect(third.happened()).toEqual(['task-interrupted']);
    expect(third.ai.requests).toHaveLength(0);
    third.tasks.enqueue(id, third.of(id).task.version);
    await settle();
    expect(third.attempts(id)).toEqual([
      'running',
      'interrupted',
      'interrupted',
    ]);
  });

  it('never repeats work that may have had an effect outside', async () => {
    const before = openOffice();
    const { id } = before.add();
    await settle();
    const storage = crash(before);
    storage.database.exec('UPDATE task_executions SET repeatable = 0');
    const after = openOffice(storage);
    await settle();
    expect(after.stateOf(id)).toBe('waiting_input');
    expect(after.ai.requests).toHaveLength(0);
  });

  it('starts nothing while the office is paused', async () => {
    const before = openOffice();
    const running = before.add();
    const queued = before.add({ assigneeId: WILL });
    await settle();
    const after = openOffice(crash(before), true);
    after.resume();
    await settle();
    expect(after.stateOf(running.id)).toBe('waiting_input');
    expect(after.stateOf(queued.id)).toBe('waiting_input');
    expect(after.ai.requests).toHaveLength(0);
    expect(after.happened().toSorted()).toEqual([
      'task-held',
      'task-interrupted',
    ]);
  });

  it('changes nothing if everything was finished', async () => {
    const before = openOffice();
    const { id } = before.add();
    await settle();
    before.ai.requests[0]!.answer('Done');
    await settle();
    const saved = before.of(id);
    const after = openOffice(crash(before));
    await settle();
    expect(after.of(id)).toEqual(saved);
    expect(after.events).toEqual([]);
  });

  it('starts nothing if the last end cannot be put right', async () => {
    const before = openOffice();
    const running = before.add();
    before.add({ assigneeId: WILL });
    await settle();
    const storage = crash(before);
    storage.database.exec(
      `CREATE TRIGGER broken BEFORE UPDATE ON task_executions
       BEGIN SELECT raise(ABORT, 'no'); END`,
    );
    const after = openOffice(storage);
    await settle();
    expect(after.problems).toHaveLength(1);
    expect(after.ai.requests).toHaveLength(0);
    expect(after.stateOf(running.id)).toBe('running');
  });

  it('counts a result that could not be saved as interrupted', async () => {
    const before = openOffice();
    const { id } = before.add();
    await settle();
    before.storage.database.exec('PRAGMA query_only = ON');
    before.ai.requests[0]!.answer('Done');
    await settle();
    expect(before.problems).not.toEqual([]);
    expect(before.stateOf(id)).toBe('running');
    before.storage.database.exec('PRAGMA query_only = OFF');
    const after = openOffice(crash(before));
    expect(after.attempts(id)).toEqual(['interrupted']);
  });
});

describe('stored tasks', () => {
  it('hold no readable text', async () => {
    const office = openOffice();
    office.add({ title: 'Private title', description: 'Private details' });
    await settle();
    office.ai.requests[0]!.answer('Private result');
    await settle();
    const { database } = office.storage;
    const stored = ['tasks', 'task_executions'].flatMap((table) =>
      database.prepare(`SELECT * FROM ${table}`).all(),
    );
    expect(stored).toHaveLength(2);
    const text = stored
      .flatMap((row) => Object.values(row))
      .map((value) =>
        value instanceof Uint8Array
          ? Buffer.from(value).toString('latin1')
          : String(value),
      )
      .join('\n');
    expect(text).toContain('completed');
    expect(text).not.toContain('Private');
  });

  it('that are damaged or swapped are left out, and the others stay', async () => {
    const office = openOffice();
    const good = office.add({ start: false });
    const bad = office.add({ title: 'Other', assigneeId: WILL });
    office.storage.database
      .prepare(
        'UPDATE tasks SET title = (SELECT title FROM tasks WHERE id = ?) WHERE id = ?',
      )
      .run(good.id, bad.id);
    await settle();
    expect(office.tasks.list().map(({ id }) => id)).toEqual([good.id]);
    expect(office.ai.requests).toHaveLength(0);
    expect(office.problems).toEqual([
      "1 stored tasks can't be read and are not shown",
    ]);
  });

  it('have a limit while they are open', () => {
    const office = openOffice();
    for (let count = 0; count < 200; count++) office.add({ start: false });
    expect(office.tasks.add(newTask({ start: false }))).toBe('too_many_tasks');
  });
});
