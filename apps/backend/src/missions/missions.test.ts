import {
  INITIAL_TEAM,
  isTaskDetails,
  type Audience,
  type LiveEvent,
  type NewTask,
  type Task,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import type { AiJob, AiResult } from '../ai/ai.ts';
import type { AiError } from '../ai/provider.ts';
import { createQueue } from '../ai/queue.ts';
import { createMemories } from '../memories/memories.ts';
import { createGateway } from '../security/gateway.ts';
import { createTasks } from '../tasks/tasks.ts';
import { openTestStorage } from '../testing.ts';
import { DELEGATION_RULES } from './rules.ts';

const [SOPHIE, WILL, JULIA, , PAUL] = INITIAL_TEAM.employees.map(
  ({ id }) => id,
) as [string, string, string, string, string];
const nameOf = (id: string) =>
  INITIAL_TEAM.employees.find((one) => one.id === id)!.displayName;

interface Request {
  job: AiJob;
  answer: (text: string, complete?: boolean) => void;
}

const settle = async () => {
  for (let turn = 0; turn < 8; turn++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

const opened: ReturnType<typeof createTasks>[] = [];
afterEach(() => {
  for (const tasks of opened.splice(0)) tasks.stop();
});

/** A backend. With the storage of another one, it is the next start. */
function openOffice({
  storage = openTestStorage(),
  rules = DELEGATION_RULES,
  paused = false,
} = {}) {
  const queue = createQueue({ stopMs: 20 });
  const requests: Request[] = [];
  const ai = {
    queue: queue.entries,
    onQueueChange: queue.onChange,
    generate: (job: AiJob) =>
      queue.run(
        { ...job, lane: { id: 'test', limit: 1 } },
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
                  model: 'test:1',
                  simulated: true,
                } as AiResult);
              },
            });
          }),
      ),
  };
  const control = { paused };
  const events: LiveEvent[] = [];
  const problems: string[] = [];
  const roster = createRoster(storage);
  const live = {
    publish: (event: LiveEvent) => events.push(event),
    add: (activity: object) => {
      events.push({ type: 'activity', activity } as LiveEvent);
    },
  };
  const memories = createMemories({
    storage,
    roster,
    ai,
    live,
    wordsOf: () => undefined,
  });
  const tasks = createTasks({
    storage,
    ai,
    roster,
    gateway: createGateway({
      team: roster.team,
      policy: { get: roster.grantsOf },
    }),
    rules,
    live,
    memories,
    isPaused: () => control.paused,
    onProblem: (problem) => problems.push(problem),
  });
  opened.push(tasks);
  tasks.start();

  const add = (change: Partial<NewTask> = {}): Task => {
    const task = tasks.add({
      id: randomUUID(),
      title: 'Plan a trip to Lisbon',
      description: 'In May, with 900 euros.',
      assigneeId: SOPHIE,
      priority: 'high',
      dueAt: 5_000,
      language: 'en-GB',
      start: true,
      coordinate: true,
      ...change,
    });
    if (typeof task === 'string') throw new Error(task);
    return task;
  };
  const of = (id: string) => tasks.details(id)!;
  /** Answers the request that runs now. */
  const answer = async (text: string, complete?: boolean) => {
    await settle();
    requests.at(-1)!.answer(text, complete);
    await settle();
  };
  const planFor = (id: string, parts: [string, string][]) =>
    answer(
      JSON.stringify({
        questions: [],
        parts: parts.map(([agentId, title]) => ({
          employee: nameOf(agentId),
          title,
          description: `Write about ${title}.`,
        })),
      }),
    ).then(() => of(id).plan!);
  return {
    storage,
    roster,
    memories,
    tasks,
    requests,
    events,
    problems,
    control,
    add,
    of,
    answer,
    planFor,
    /** A mission whose parts wait or run. */
    async divided(
      parts: [string, string][] = [
        [WILL, 'Budget'],
        [JULIA, 'Phrases'],
      ],
    ) {
      const { id } = add();
      const plan = await planFor(id, parts);
      const accepted = tasks.acceptPlan(id, {
        planId: plan.id,
        parts: plan.parts.map(({ position }) => position),
      });
      if (typeof accepted === 'string') throw new Error(accepted);
      return { id, plan, parts: of(id).parts! };
    },
    happened: () =>
      events.flatMap((event) =>
        event.type === 'activity' ? [event.activity.event] : [],
      ),
    pause: () => {
      control.paused = true;
      queue.pause();
      tasks.hold();
    },
    resume: () => {
      control.paused = false;
      queue.resume();
    },
    count: () =>
      Number(
        storage.database.prepare('SELECT count(*) AS count FROM tasks').get()
          ?.count,
      ),
  };
}

const states = (tasks: readonly Task[] = []) => tasks.map(({ state }) => state);

describe('a plan for the team', () => {
  it('waits for the CEO and starts nothing by itself', async () => {
    const office = openOffice();
    const { id } = office.add();
    const plan = await office.planFor(id, [
      [WILL, 'Budget'],
      [SOPHIE, 'Itinerary'],
    ]);
    const details = office.of(id);
    expect(isTaskDetails(details)).toBe(true);
    expect(details.task).toMatchObject({
      state: 'waiting_input',
      plan: 'proposed',
      coordinate: true,
    });
    expect(plan.parts.map(({ assigneeId }) => assigneeId)).toEqual([
      WILL,
      SOPHIE,
    ]);
    expect(details.executions).toMatchObject([
      { state: 'completed', model: 'test:1', simulated: true },
    ]);
    expect(office.count()).toBe(1);
    expect(office.requests).toHaveLength(1);
    expect(office.requests[0]!.job.schema).toBeDefined();
    expect(office.happened()).toEqual([
      'task-queued',
      'task-started',
      'task-planned',
    ]);
  });

  it('becomes exactly the chosen parts, once', async () => {
    const office = openOffice();
    const { id } = office.add();
    const plan = await office.planFor(id, [
      [WILL, 'Budget'],
      [JULIA, 'Phrases'],
      [PAUL, 'Museums'],
    ]);
    const acceptance = { planId: plan.id, parts: [2, 0] };
    expect(office.tasks.acceptPlan(id, acceptance)).toMatchObject({
      state: 'waiting_dependency',
      plan: 'accepted',
    });
    const parts = office.of(id).parts!;
    expect(parts).toMatchObject([
      { title: 'Budget', assigneeId: WILL, priority: 'high', dueAt: 5_000 },
      { title: 'Museums', assigneeId: PAUL, state: 'queued' },
    ]);
    expect(parts[0]!.part).toEqual({ parentId: id, missionId: id, depth: 1 });
    // The same again, in any order, is harmless. Another choice is refused.
    expect(
      office.tasks.acceptPlan(id, { ...acceptance, parts: [0, 2] }),
    ).toMatchObject({ plan: 'accepted' });
    expect(office.tasks.acceptPlan(id, { ...acceptance, parts: [1] })).toBe(
      'outdated',
    );
    expect(office.tasks.rejectPlan(id, plan.id)).toBe('outdated');
    expect(office.count()).toBe(3);
    const happened = office.happened();
    expect(happened.filter((one) => one === 'task-delegated')).toHaveLength(2);
    // Neither the database nor the activity shows a word of it.
    const activity = office.events.filter(({ type }) => type === 'activity');
    expect(JSON.stringify(activity)).not.toContain('Budget');
    const stored = office.storage.database
      .prepare('SELECT content FROM task_plans')
      .get()?.content as Uint8Array;
    expect(Buffer.from(stored).includes('Budget')).toBe(false);
  });

  it('can be refused, and made again after a change', async () => {
    const office = openOffice();
    const { id } = office.add();
    const plan = await office.planFor(id, [[WILL, 'Budget']]);
    const rejected = office.tasks.rejectPlan(id, plan.id) as Task;
    expect(rejected).toMatchObject({
      state: 'waiting_input',
      plan: 'rejected',
    });
    expect(office.tasks.rejectPlan(id, plan.id)).toEqual(rejected);
    expect(office.tasks.acceptPlan(id, { planId: plan.id, parts: [0] })).toBe(
      'outdated',
    );
    expect(office.tasks.enqueue(id, rejected.version)).toMatchObject({
      state: 'queued',
    });
    const next = await office.planFor(id, [[WILL, 'Costs']]);
    expect(next.id).not.toBe(plan.id);
    // It was for other words, so it can't be accepted any more.
    const { version } = office.of(id).task;
    office.tasks.change(id, { version, title: 'Plan a trip to Porto' });
    expect(office.of(id).plan?.id).toBe(plan.id);
    expect(office.tasks.acceptPlan(id, { planId: next.id, parts: [0] })).toBe(
      'outdated',
    );
    expect(office.count()).toBe(1);
  });

  it('can ask the CEO for what is missing', async () => {
    const office = openOffice();
    const { id } = office.add();
    await office.answer('{"questions":["When?"],"parts":[]}');
    const { task, plan } = office.of(id);
    expect(task).toMatchObject({ state: 'waiting_input', plan: 'incomplete' });
    expect(plan?.questions).toEqual(['When?']);
    expect(office.happened()).toContain('task-unclear');
    const planId = plan!.id;
    expect(office.tasks.acceptPlan(id, { planId, parts: [0] })).toBe(
      'outdated',
    );
  });

  it.each([
    ['is no plan', 'I will do it.'],
    [
      'names somebody else',
      '{"questions":[],"parts":[{"employee":"Mia","title":"a","description":"b"}]}',
    ],
    [
      'wants more',
      '{"questions":[],"parts":[{"employee":"Will","title":"a","description":"b","tool":"file.read"}]}',
    ],
  ])('creates nothing if the answer %s', async (_, text) => {
    const office = openOffice();
    const { id } = office.add();
    await office.answer(text);
    const { task, plan, executions } = office.of(id);
    expect(task).toMatchObject({ state: 'failed', problem: 'invalid_plan' });
    expect(plan).toBeUndefined();
    expect(executions[0]!.result).toBeUndefined();
    expect(office.count()).toBe(1);
    // Nothing is tried again by itself.
    expect(office.requests).toHaveLength(1);
  });

  it('that was cut off is not used', async () => {
    const office = openOffice();
    const { id } = office.add();
    await office.answer('{"questions":[],"parts":[', false);
    expect(office.of(id).task).toMatchObject({ problem: 'cut_off' });
  });

  it('of another task or nowhere is not found', async () => {
    const office = openOffice();
    const { id } = office.add();
    const plan = await office.planFor(id, [[WILL, 'Budget']]);
    const other = office.add({ start: false });
    const acceptance = { planId: plan.id, parts: [0] };
    expect(office.tasks.acceptPlan(other.id, acceptance)).toBe('not_found');
    expect(office.tasks.acceptPlan(randomUUID(), acceptance)).toBe('not_found');
    expect(office.tasks.acceptPlan(id, { ...acceptance, parts: [0, 9] })).toBe(
      'outdated',
    );
  });

  it('that is damaged is reported, and the task stays usable', async () => {
    const office = openOffice();
    const { id } = office.add();
    const plan = await office.planFor(id, [[WILL, 'Budget']]);
    office.storage.database.exec(
      'UPDATE task_plans SET content = zeroblob(60)',
    );
    expect(office.of(id).plan).toBeUndefined();
    expect(office.tasks.acceptPlan(id, { planId: plan.id, parts: [0] })).toBe(
      'not_found',
    );
    expect(office.problems.length).toBeGreaterThan(0);
    expect(office.tasks.enqueue(id, office.of(id).task.version)).toMatchObject({
      state: 'queued',
    });
  });
});

describe('who may delegate', () => {
  it('follows from the permissions, with everyone for the coordinator', () => {
    const { tasks } = openOffice();
    const delegates = new Map(
      tasks.delegates().map(({ agentId, to }) => [agentId, to]),
    );
    expect(delegates.get(SOPHIE)).toEqual(
      INITIAL_TEAM.employees.map(({ id }) => id),
    );
    expect(delegates.get(WILL)).toEqual([WILL, PAUL]);
    // Paul could only ask himself.
    expect(delegates.has(PAUL)).toBe(false);
    expect(
      tasks.add({
        id: randomUUID(),
        title: 'Plan',
        description: '',
        assigneeId: PAUL,
        priority: 'low',
        dueAt: null,
        language: 'en-GB',
        start: true,
        coordinate: true,
      }),
    ).toBe('not_available');
  });

  it('offers a model only those who are allowed', async () => {
    const office = openOffice();
    const { id } = office.add({ assigneeId: WILL });
    await settle();
    const { messages } = office.requests[0]!.job;
    expect(messages[0]!.content).toContain('Paul');
    expect(messages[0]!.content).not.toContain('Julia');
    await office.planFor(id, [[JULIA, 'Phrases']]);
    expect(office.of(id).task.problem).toBe('invalid_plan');
  });

  it('is checked again when the CEO accepts', async () => {
    const office = openOffice();
    const { id } = office.add();
    const plan = await office.planFor(id, [
      [WILL, 'Budget'],
      [JULIA, 'Phrases'],
    ]);
    const take = (where: string) =>
      office.storage.database.exec(
        `DELETE FROM agent_permissions WHERE tool = 'task.create' AND ${where}`,
      );
    take("agent_id = 'agent-01' AND scope = 'finance'");
    const accept = (parts: number[]) =>
      office.tasks.acceptPlan(id, { planId: plan.id, parts });
    expect(accept([0, 1])).toBe('not_available');
    expect(office.count()).toBe(1);
    // A permission that needs approval doesn't count as one either.
    office.storage.database.exec(
      "UPDATE agent_permissions SET permission = 'approval' WHERE scope = 'education'",
    );
    expect(accept([1])).toBe('not_available');
    take("agent_id = 'agent-01'");
    const { version } = office.of(id).task;
    expect(office.tasks.enqueue(id, version)).toBe('not_available');
  });

  it('never reaches further than the task above', async () => {
    const office = openOffice();
    const { id, parts } = await office.divided([[WILL, 'Budget']]);
    const [part] = parts as [Task];
    await settle();
    office.tasks.cancel(part.id);
    const { version } = office.of(part.id).task;
    expect(
      office.tasks.change(part.id, { version, coordinate: true }),
    ).toMatchObject({ coordinate: true });
    // Will may ask Paul, but Sophie no longer may.
    office.storage.database.exec(
      "DELETE FROM agent_permissions WHERE agent_id = 'agent-01' AND scope = 'research'",
    );
    expect(office.tasks.enqueue(part.id, version + 1)).toBe('not_available');
    expect(office.of(id).task.state).toBe('waiting_input');
  });
});

describe('limits', () => {
  const small = { ...DELEGATION_RULES, mostDepth: 2, mostParts: 3 };

  it('hold for the depth and for all levels together', async () => {
    const office = openOffice({ rules: small });
    const { id, parts } = await office.divided([
      [WILL, 'Budget'],
      [JULIA, 'Phrases'],
    ]);
    const [will] = parts as [Task];
    await office.answer('Phrases or budget');
    await office.answer('The other one');
    expect(states(office.of(id).parts)).toEqual(['completed', 'completed']);
    expect(office.of(id).task.state).toBe('waiting_input');

    // A new part for a second level, which has room for one.
    const other = openOffice({ rules: small });
    const mission = await other.divided([
      [WILL, 'Budget'],
      [JULIA, 'Phrases'],
    ]);
    const first = mission.parts[0]!;
    await settle();
    other.tasks.cancel(first.id);
    other.tasks.cancel(mission.parts[1]!.id);
    const { version } = other.of(first.id).task;
    other.tasks.change(first.id, { version, coordinate: true });
    other.tasks.enqueue(first.id, version + 1);
    await other.planFor(first.id, [
      [WILL, 'One'],
      [PAUL, 'Two'],
    ]);
    expect(other.of(first.id).task.problem).toBe('invalid_plan');
    other.tasks.enqueue(first.id, other.of(first.id).task.version);
    const plan = await other.planFor(first.id, [[PAUL, 'Two']]);
    other.tasks.acceptPlan(first.id, { planId: plan.id, parts: [0] });
    const [deep] = other.of(first.id).parts as [Task];
    expect(deep.part).toEqual({
      parentId: first.id,
      missionId: mission.id,
      depth: 2,
    });
    expect(other.of(mission.id).task.state).toBe('waiting_dependency');
    // Neither deeper nor more.
    await settle();
    other.tasks.cancel(deep.id);
    expect(
      other.tasks.change(deep.id, {
        version: other.of(deep.id).task.version,
        assigneeId: WILL,
        coordinate: true,
      }),
    ).toBe('not_available');
    expect(will.part?.depth).toBe(1);
  });

  it('can be raised for a more capable model, in one place', async () => {
    const parts = Array.from({ length: 14 }, (_, index): [string, string] => [
      index % 2 ? WILL : JULIA,
      `Part ${index}`,
    ]);
    const usual = openOffice();
    const refused = usual.add();
    await usual.planFor(refused.id, parts);
    expect(usual.of(refused.id).task.problem).toBe('invalid_plan');

    const office = openOffice({
      rules: { ...DELEGATION_RULES, mostParts: 20, mostPartsAtOnce: 15 },
    });
    const { id } = await office.divided(parts);
    expect(office.of(id).parts).toHaveLength(14);
    expect(office.of(id).task.state).toBe('waiting_dependency');
  });

  it('are the approved ones', () => {
    expect(DELEGATION_RULES).toMatchObject({
      mostDepth: 3,
      mostParts: 12,
      mostPartsAtOnce: 6,
      mostQuestions: 5,
    });
    expect(DELEGATION_RULES.autonomyOf(SOPHIE)).toBe('review');
  });
});

describe('a divided task', () => {
  it('waits for its parts, and then for the CEO', async () => {
    const office = openOffice();
    const { id, parts } = await office.divided();
    expect(office.of(id).task.state).toBe('waiting_dependency');
    await office.answer('First');
    expect(office.of(id).task.state).toBe('waiting_dependency');
    await office.answer('Second');
    const { task } = office.of(id);
    expect(task).toMatchObject({ state: 'waiting_input', plan: 'accepted' });
    expect(office.happened().at(-1)).toBe('task-parts-ended');
    // It can't be done or planned a second time.
    expect(office.tasks.enqueue(id, task.version)).toBe('outdated');
    expect(
      office.tasks.change(id, { version: task.version, title: 'Other' }),
    ).toBe('outdated');
    expect(office.requests).toHaveLength(3);
    // What pages were told is what is stored.
    const told = new Map<string, Task>();
    for (const event of office.events) {
      if (event.type === 'task') told.set(event.task.id, event.task);
    }
    expect(told.get(id)).toEqual(task);
    expect(told.get(parts[0]!.id)?.state).toBe('completed');
  });

  it('goes on after a failed part, which can be started again', async () => {
    const office = openOffice();
    const { id } = await office.divided();
    await office.answer('');
    expect(office.of(id).task.state).toBe('waiting_dependency');
    await office.answer('Second');
    const failed = office.of(id).parts!.find((one) => one.state === 'failed')!;
    expect(office.of(id).task.state).toBe('waiting_input');
    office.tasks.enqueue(failed.id, failed.version);
    expect(office.of(id).task.state).toBe('waiting_dependency');
    await office.answer('First');
    expect(office.of(id).task.state).toBe('waiting_input');
    expect(states(office.of(id).parts)).toEqual(['completed', 'completed']);
  });

  it('takes everything below it along when it is cancelled', async () => {
    const office = openOffice();
    const { id, parts } = await office.divided();
    await settle();
    expect(states(office.of(id).parts)).toContain('running');
    office.tasks.cancel(id);
    await settle();
    expect(office.of(id).task.state).toBe('cancelled');
    expect(states(office.of(id).parts)).toEqual(['cancelled', 'cancelled']);
    expect(office.requests).toHaveLength(2);
    expect(office.requests[1]!.job.signal?.aborted).toBe(true);
    const cancelled = office
      .happened()
      .filter((one) => one === 'task-cancelled');
    expect(cancelled).toHaveLength(1 + parts.length);
    const { version } = office.of(id).task;
    expect(office.tasks.enqueue(id, version)).toBe('outdated');
  });

  it('waits for the CEO when the queue is emptied', async () => {
    const office = openOffice();
    const { id } = await office.divided();
    await settle();
    office.tasks.cancelAll();
    await settle();
    expect(states(office.of(id).parts)).toEqual(['cancelled', 'cancelled']);
    expect(office.of(id).task.state).toBe('waiting_input');
  });
});

describe('the emergency pause', () => {
  it('holds a mission completely, and resuming starts nothing', async () => {
    const office = openOffice();
    const { id } = await office.divided();
    await settle();
    office.pause();
    await settle();
    const held = [office.of(id).task, ...office.of(id).parts!];
    expect(states(held)).toEqual(Array(3).fill('waiting_input'));
    expect(held.every(({ problem }) => problem === 'paused')).toBe(true);
    office.resume();
    await settle();
    expect(office.requests).toHaveLength(2);
    const [first, second] = office.of(id).parts!;
    office.tasks.enqueue(first!.id, first!.version);
    expect(office.of(id).task.state).toBe('waiting_dependency');
    await office.answer('First');
    expect(office.of(id).task.state).toBe('waiting_input');
    office.tasks.cancel(second!.id);
    expect(office.of(id).task.problem).toBeUndefined();
  });

  it('refuses to accept a plan, but not to reject it', async () => {
    const office = openOffice();
    const { id } = office.add();
    const plan = await office.planFor(id, [[WILL, 'Budget']]);
    office.pause();
    const acceptance = { planId: plan.id, parts: [0] };
    expect(office.tasks.acceptPlan(id, acceptance)).toBe('office_paused');
    expect(office.count()).toBe(1);
    expect(office.of(id).task.plan).toBe('proposed');
    office.resume();
    await settle();
    expect(office.requests).toHaveLength(1);
    expect(office.tasks.acceptPlan(id, acceptance)).toMatchObject({
      plan: 'accepted',
    });
    office.pause();
    expect(office.tasks.rejectPlan(id, plan.id)).toBe('outdated');
  });

  it('stops planning, which then starts again only by the CEO', async () => {
    const office = openOffice();
    const { id } = office.add();
    await settle();
    office.pause();
    await settle();
    office.resume();
    await settle();
    expect(office.of(id).task).toMatchObject({
      state: 'waiting_input',
      problem: 'paused',
    });
    expect(office.of(id).plan).toBeUndefined();
    expect(office.requests).toHaveLength(1);
  });
});

describe('after a restart', () => {
  const restart = (office: ReturnType<typeof openOffice>, paused = false) => {
    office.tasks.stop();
    return openOffice({ storage: office.storage, paused });
  };

  it('a plan still waits, and can be accepted once', async () => {
    const before = openOffice();
    const { id } = before.add();
    const plan = await before.planFor(id, [[WILL, 'Budget']]);
    const acceptance = { planId: plan.id, parts: [0] };
    const after = restart(before);
    expect(after.of(id).plan).toEqual(plan);
    after.tasks.acceptPlan(id, acceptance);
    const again = restart(after);
    expect(again.tasks.acceptPlan(id, acceptance)).toMatchObject({
      plan: 'accepted',
    });
    expect(again.count()).toBe(2);
  });

  it('parts go on, and the interrupted one once more', async () => {
    const before = openOffice();
    const { id } = await before.divided();
    await settle();
    const after = restart(before);
    expect(after.of(id).task.state).toBe('waiting_dependency');
    await after.answer('First');
    await after.answer('Second');
    expect(states(after.of(id).parts)).toEqual(['completed', 'completed']);
    expect(after.of(id).task.state).toBe('waiting_input');
    expect(after.happened()).toContain('task-parts-ended');
  });

  it('or a restore during a pause, everything waits', async () => {
    const before = openOffice();
    const { id } = await before.divided();
    await settle();
    const after = restart(before, true);
    await settle();
    expect(after.of(id).task.state).toBe('waiting_input');
    expect(states(after.of(id).parts)).toEqual([
      'waiting_input',
      'waiting_input',
    ]);
    expect(after.requests).toHaveLength(0);
  });

  it('planning that was interrupted happens once more', async () => {
    const before = openOffice();
    const { id } = before.add();
    await settle();
    const after = restart(before);
    await after.planFor(id, [[WILL, 'Budget']]);
    expect(after.of(id).task.plan).toBe('proposed');
    expect(after.of(id).executions.map(({ state }) => state)).toEqual([
      'completed',
      'interrupted',
    ]);
  });
});

describe('private memories', () => {
  const remember = (
    office: ReturnType<typeof openOffice>,
    text: string,
    audience: Audience,
  ) => office.memories.add({ id: randomUUID(), kind: 'fact', text, audience });

  it('never reach a plan or a part of it', async () => {
    const office = openOffice();
    remember(office, 'Lisbon secret of Sophie', {
      type: 'private',
      agentId: SOPHIE,
    });
    remember(office, 'Budget secret of Will', {
      type: 'private',
      agentId: WILL,
    });
    remember(office, 'Budget for two', {
      type: 'selected',
      agentIds: [SOPHIE, WILL],
      departmentIds: [],
    });
    remember(office, 'Lisbon budget for all', { type: 'everyone' });
    const { parts } = await office.divided();
    await office.answer('First');
    await office.answer('Second');
    const asked = office.requests.map(({ job }) =>
      JSON.stringify(job.messages),
    );
    expect(asked).toHaveLength(3);
    for (const text of asked) {
      expect(text).not.toContain('secret');
      // Julia belongs to this mission too.
      expect(text).not.toContain('for two');
    }
    expect(asked[0]).toContain('Lisbon budget for all');
    // Outside a mission nothing has changed.
    const alone = office.add({ coordinate: false, title: 'Lisbon' });
    await settle();
    expect(JSON.stringify(office.requests.at(-1)!.job.messages)).toContain(
      'Lisbon secret of Sophie',
    );
    // Only the CEO's own words can become a memory.
    expect(office.tasks.wordsOf(alone.id, SOPHIE)).toBeDefined();
    const [part] = parts as [Task];
    expect(office.tasks.wordsOf(part.id, part.assigneeId)).toBeUndefined();
  });
});

describe('the orchestration', () => {
  it('names no employee, department or provider', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const folder = new URL('.', import.meta.url);
    const names = [
      ...INITIAL_TEAM.employees.flatMap(({ id, displayName }) => [
        id,
        displayName,
      ]),
      ...INITIAL_TEAM.departments.map(({ id }) => `'${id}'`),
      'ollama',
      'openai',
      'claude',
    ];
    const files = readdirSync(folder).filter((one) => !one.includes('.test.'));
    expect(files.length).toBeGreaterThan(2);
    for (const file of files) {
      const code = readFileSync(new URL(file, folder), 'utf8').toLowerCase();
      for (const name of names) {
        expect(code.includes(name.toLowerCase()), `${file}: ${name}`).toBe(
          false,
        );
      }
    }
  });

  it('works for people who are not in the first team', async () => {
    const { createDelegation } = await import('./delegation.ts');
    const base = createRoster(openTestStorage()).all()[0]!;
    const people = [
      { ...base, id: 'custom-1', departmentId: 'new-department' },
      { ...base, id: 'custom-2', departmentId: 'garden' },
      { ...base, id: 'custom-3', departmentId: 'garden', active: false },
    ];
    const delegation = createDelegation({
      rules: DELEGATION_RULES,
      roster: {
        all: () => people,
        find: (id) => people.find((one) => one.id === id && one.active),
      },
      gateway: createGateway({
        team: () => ({ employees: people }),
        policy: new Map([
          ['custom-1', { 'task.create': { garden: 'allowed' } }],
        ]),
      }),
    });
    expect(delegation.delegates()).toEqual([
      { agentId: 'custom-1', to: ['custom-2'] },
    ]);
  });
});
