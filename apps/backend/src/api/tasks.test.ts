import { once } from 'node:events';
import {
  CSRF_HEADER,
  EVENTS_PATH,
  INITIAL_TEAM,
  isDelegatesList,
  isLiveEvent,
  isTaskDetails,
  isTaskList,
  LOGOUT_PATH,
  LONGEST_DESCRIPTION,
  PAUSE_PATH,
  QUEUE_CANCEL_PATH,
  TASKS_PATH,
  type LiveEvent,
  type Task,
  type TaskState,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createAi } from '../ai/ai.ts';
import { createPauseMemory } from '../supervision/pauseFile.ts';
import {
  TEST_ORIGIN,
  expectError,
  MOCK_SETTINGS,
  openTestStorage,
  ORIGIN,
  startTestOffice,
} from '../testing.ts';

const SOPHIE = INITIAL_TEAM.employees[0]!.id;
let office: Awaited<ReturnType<typeof startTestOffice>>;
let session: Awaited<ReturnType<typeof office.setUp>>;

beforeEach(async () => {
  office = await startTestOffice();
  session = await office.setUp();
});
afterEach(async () => {
  await office.stop();
});

const newTask = (change: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  title: 'Plan the week',
  description: '',
  assigneeId: SOPHIE,
  priority: 'medium',
  dueAt: null,
  language: 'en-GB',
  start: false,
  ...change,
});
const request = (method: string, path = '', body?: unknown) =>
  fetch(`${office.baseUrl}${TASKS_PATH}${path}`, {
    method,
    headers: {
      ...session,
      origin: ORIGIN,
      'content-type': 'application/json',
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
const add = async (change?: Record<string, unknown>) => {
  const response = await request('POST', '', newTask(change));
  expect(response.status).toBe(200);
  return (await response.json()) as Task;
};
const until = (id: string, state: TaskState) =>
  vi.waitFor(async () => {
    const details: unknown = await (await request('GET', `/${id}`)).json();
    if (!isTaskDetails(details)) throw new Error('No task');
    expect(details.task.state).toBe(state);
    return details;
  }, 10_000);

describe('task API', () => {
  it('needs the CEO, and the CSRF token for every change', async () => {
    const path = `${TASKS_PATH}/${randomUUID()}`;
    for (const [method, address] of [
      ['GET', TASKS_PATH],
      ['POST', TASKS_PATH],
      ['GET', path],
      ['PATCH', path],
      ['POST', `${path}/start`],
      ['POST', `${path}/cancel`],
      ['GET', `${TASKS_PATH}/delegates`],
      ['POST', `${path}/plan/accept`],
      ['POST', `${path}/plan/reject`],
    ] as const) {
      const send = (headers: Record<string, string>) =>
        fetch(office.baseUrl + address, {
          method,
          headers: { origin: ORIGIN, ...headers },
        });
      await expectError(await send({}), 401, 'not_authenticated');
      if (method === 'GET') continue;
      const { cookie } = session;
      await expectError(await send({ cookie }), 403, 'csrf_failed');
      await expectError(
        await send({ cookie, [CSRF_HEADER]: 'wrong' }),
        403,
        'csrf_failed',
      );
    }
  });

  it('takes only exact decisions about a plan', async () => {
    const { id } = await add();
    const planId = randomUUID();
    for (const body of [
      {},
      { planId },
      { planId, parts: [] },
      { planId, parts: [0, 0] },
      { planId, parts: ['0'] },
      { planId, parts: [-1] },
      { planId, parts: [0], approved: true },
      { planId: 'x', parts: [0] },
    ]) {
      const response = await request('POST', `/${id}/plan/accept`, body);
      await expectError(response, 400, 'invalid_request');
    }
    await expectError(
      await request('POST', `/${id}/plan/accept`, { planId, parts: [0] }),
      404,
      'not_found',
    );
    await expectError(
      await request('POST', `/${id}/plan/reject`, { planId, parts: [0] }),
      400,
      'invalid_request',
    );
    await expectError(
      await request('POST', `/${id}/plan/reject`, { planId }),
      404,
      'not_found',
    );
  });

  it('plans only with those who may, and never takes a wrong plan', async () => {
    const answer = await request('GET', '/delegates');
    const list: unknown = await answer.json();
    if (!isDelegatesList(list)) throw new Error('No delegates');
    expect(list.delegates.map(({ agentId }) => agentId)).toContain(SOPHIE);
    const paul = newTask({ assigneeId: 'agent-05', coordinate: true });
    await expectError(await request('POST', '', paul), 409, 'not_available');
    await expectError(
      await request('POST', '', newTask({ coordinate: 'yes' })),
      400,
      'invalid_request',
    );
    // The mock answers with a sentence, which is no plan.
    const { id } = await add({ coordinate: true, start: true });
    const { task } = await until(id, 'failed');
    expect(task).toMatchObject({ coordinate: true, problem: 'invalid_plan' });
  });

  it.each([
    ['no title', { title: '  ' }],
    ['a long title', { title: 'a'.repeat(121) }],
    ['a title with two lines', { title: 'a\nb' }],
    [
      'a long description',
      { description: 'a'.repeat(LONGEST_DESCRIPTION + 1) },
    ],
    ['a hidden character', { description: 'a\u0000b' }],
    ['another state', { state: 'completed' }],
    ['a result', { result: 'Done' }],
    ['an unknown priority', { priority: 'urgent' }],
    ['a date as text', { dueAt: '2030-01-01' }],
    ['a date in the wrong unit', { dueAt: 1e15 }],
    ['an unknown language', { language: 'fr' }],
    ['another kind of ID', { id: 'task-1' }],
    ['a start that is no answer', { start: 'yes' }],
  ])('refuses %s', async (_name, change) => {
    const response = await request('POST', '', newTask(change));
    await expectError(response, 400, 'invalid_request');
    const list: unknown = await (await request('GET')).json();
    expect(list).toEqual({ tasks: [], next: null });
  });

  it('refuses the CEO and unknown people as assignee', async () => {
    for (const assigneeId of ['ceo', 'agent-06', 'agent-99']) {
      const response = await request('POST', '', newTask({ assigneeId }));
      await expectError(response, 404, 'not_found');
    }
  });

  it('adds, changes, starts and shows a task', async () => {
    const draft = await add({ description: 'Line one\r\nLine two' });
    expect(draft).toMatchObject({
      state: 'draft',
      description: 'Line one\nLine two',
    });
    const changed = await request('PATCH', `/${draft.id}`, {
      version: draft.version,
      priority: 'high',
    });
    const { version } = (await changed.json()) as Task;
    await expectError(
      await request('POST', `/${draft.id}/start`, { version: draft.version }),
      409,
      'outdated',
    );
    await request('POST', `/${draft.id}/start`, { version });
    const { executions } = await until(draft.id, 'completed');
    // The mock is always named.
    expect(executions[0]).toMatchObject({ simulated: true, attempt: 1 });
    const list: unknown = await (await request('GET')).json();
    expect(isTaskList(list)).toBe(true);
    await expectError(
      await request('POST', `/${draft.id}/cancel`, {}),
      409,
      'outdated',
    );
  });

  it.each([
    ['PATCH', { version: 1 }],
    ['PATCH', { title: 'x' }],
    ['PATCH', { version: 1, state: 'completed' }],
    ['PATCH', { version: 1.5, title: 'x' }],
  ])('refuses a wrong change: %s %j', async (method, body) => {
    const { id } = await add();
    await expectError(
      await request(method, `/${id}`, body),
      400,
      'invalid_request',
    );
  });

  it('knows no other tasks', async () => {
    const path = `/${randomUUID()}`;
    await expectError(await request('GET', path), 404, 'not_found');
    await expectError(
      await request('POST', `${path}/start`, { version: 1 }),
      404,
      'not_found',
    );
    await expectError(
      await request('POST', `${path}/cancel`, {}),
      404,
      'not_found',
    );
  });

  it('starts none while the office is paused, and keeps drafts', async () => {
    await office.post(PAUSE_PATH, {}, session);
    await expectError(
      await request('POST', '', newTask({ start: true })),
      423,
      'office_paused',
    );
    const { id, version } = await add();
    await expectError(
      await request('POST', `/${id}/start`, { version }),
      423,
      'office_paused',
    );
  });

  it('tells every page about the task, the employee and the activity', async () => {
    const socket = new WebSocket(
      `ws://127.0.0.1:${office.port}${EVENTS_PATH}`,
      { headers: { origin: ORIGIN, cookie: session.cookie } },
    );
    const events: LiveEvent[] = [];
    socket.on('message', (data: Buffer) => {
      events.push(JSON.parse(data.toString()) as LiveEvent);
    });
    await once(socket, 'message');
    const { id } = await add({ start: true });
    await until(id, 'completed');
    await vi.waitFor(() => {
      const states = events.flatMap((event) =>
        event.type === 'states'
          ? event.states.agents
              .filter(({ agentId }) => agentId === SOPHIE)
              .map(({ state }) => state)
          : [],
      );
      expect(states.at(-1)).toBe('completed');
    }, 10_000);
    expect(events.every(isLiveEvent)).toBe(true);
    const states = events.flatMap((event) =>
      event.type === 'task' ? [event.task.state] : [],
    );
    expect(states).toEqual(['queued', 'running', 'completed']);
    socket.close();
  });

  it('cancels tasks with the queue, but no drafts', async () => {
    await office.stop();
    const ai = createAi(MOCK_SETTINGS);
    office = await startTestOffice({
      ai: { ...ai, generate: () => new Promise<never>(() => {}) },
    });
    session = await office.setUp();
    const queued = await add({ start: true });
    const draft = await add();
    await office.post(QUEUE_CANCEL_PATH, {}, session);
    await until(queued.id, 'cancelled');
    await until(draft.id, 'draft');
  });

  it('keeps tasks after signing out and after a restart', async () => {
    await office.stop();
    const storage = openTestStorage();
    // The next backend uses the same database.
    const close = storage.database.close.bind(storage.database);
    storage.database.close = () => undefined;
    office = await startTestOffice({ storage });
    session = await office.setUp();
    const { id } = await add({ title: 'Stays' });
    await office.post(LOGOUT_PATH, {}, session);
    await office.stop();
    office = await startTestOffice({
      storage,
      pauseStore: createPauseMemory(),
    });
    const stored = storage.database.prepare('SELECT id FROM tasks').all();
    expect(stored).toEqual([{ id }]);
    storage.database.close = close;
  });

  /** A backend whose employees answer with invented texts. */
  const withTeam = async (fails: (agentId: string) => boolean) => {
    await office.stop();
    const ai = createAi(MOCK_SETTINGS);
    const asked: { agentId: string; text: string }[] = [];
    office = await startTestOffice({
      ai: {
        ...ai,
        generate: ({ agentId, schema, messages, onStart }) => {
          onStart?.(TEST_ORIGIN);
          asked.push({ agentId, text: messages.at(-1)?.content ?? '' });
          const text = schema
            ? JSON.stringify({
                questions: [],
                parts: ['Will', 'Julia'].map((employee, index) => ({
                  number: index + 1,
                  employee,
                  title: `Part of ${employee}`,
                  description: 'Write it.',
                  uses_results_of: [],
                })),
              })
            : fails(agentId)
              ? ''
              : `Text of ${agentId}`;
          return Promise.resolve({
            text,
            complete: true,
            provider: 'test',
            model: 'test:1',
            simulated: true,
          } as never);
        },
      },
    });
    session = await office.setUp();
    const { id } = await add({ start: true, coordinate: true });
    const { plan } = await until(id, 'waiting_input');
    const acceptance = { planId: plan?.id, parts: [0, 1] };
    await request('POST', `/${id}/plan/accept`, acceptance);
    return { id, asked };
  };

  it('carries a mission from the plan to the final report', async () => {
    const { id, asked } = await withTeam(() => false);
    const { task, executions, parts } = await until(id, 'completed');
    expect(task.partial).toBeUndefined();
    expect(executions.map(({ kind }) => kind)).toEqual(['report', 'plan']);
    expect(executions[0]?.report?.parts.map(({ taskId }) => taskId)).toEqual(
      parts?.map((part) => part.id),
    );
    expect(asked.map(({ agentId }) => agentId)).toEqual([
      SOPHIE,
      'agent-02',
      'agent-03',
      SOPHIE,
    ]);
    expect(asked[3]?.text).toContain('> Text of agent-02');
  });

  it('combines a partial result only with the approval of the CEO', async () => {
    const { id, asked } = await withTeam((agentId) => agentId === 'agent-03');
    const { task, parts } = await until(id, 'waiting_input');
    const { version } = task;
    const send = (body: unknown) => request('POST', `/${id}/report`, body);
    for (const body of [
      {},
      { version },
      { version, partial: true, without: [] },
      { version, partial: true, cancels: [] },
      { version, partial: 'yes', without: [], cancels: [] },
      { version, partial: true, without: ['x'], cancels: [] },
      { version, partial: true, without: [], cancels: [], approvedAt: 1 },
    ]) {
      await expectError(await send(body), 400, 'invalid_request');
    }
    await expectError(
      await send({ version, partial: false, without: [], cancels: [] }),
      409,
      'needs_approval',
    );
    await expectError(
      await send({
        version: version - 1,
        partial: true,
        without: [],
        cancels: [],
      }),
      409,
      'outdated',
    );
    // Without the CSRF token, and without a session.
    const others: Record<string, string>[] = [{ cookie: session.cookie }, {}];
    for (const headers of others) {
      const answer = await office.post(
        `${TASKS_PATH}/${id}/report`,
        { version, partial: true, without: [], cancels: [] },
        headers,
      );
      expect([401, 403]).toContain(answer.status);
    }
    expect(asked).toHaveLength(3);
    expect(
      (await send({ version, partial: true, without: [], cancels: [] })).status,
    ).toBe(200);
    const done = await until(id, 'completed');
    expect(done.task.partial).toBe(true);
    const failed = parts!.find(({ state }) => state === 'failed')!;
    await expectError(
      await request('POST', `/${failed.id}/start`, { version: failed.version }),
      409,
      'mission_closed',
    );
  });
});
