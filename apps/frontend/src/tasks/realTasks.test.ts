import type { Task } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Indicators } from '../app/Indicators.tsx';
import { enGB } from '../i18n/en-GB.ts';
import { EmployeeProfile } from '../people/EmployeeProfile.tsx';
import { addTask, loadTask, startTask } from '../services/tasks.ts';
import { fromDateField, toDateField } from './dates.ts';
import { TaskBoard } from './TaskBoard.tsx';
import { taskProblemText } from './TaskParts.tsx';
import { createTaskStore, taskStore } from './taskStore.ts';

const task = (change: Partial<Task> = {}): Task => ({
  id: 'one',
  title: 'Plan <the> week',
  description: '',
  assigneeId: 'agent-01',
  priority: 'medium',
  dueAt: null,
  state: 'queued',
  version: 1,
  createdAt: 1,
  updatedAt: 1,
  ...change,
});
const reply = (body: unknown, status = 200) => {
  const fetched = vi.fn(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetched);
  return fetched;
};

afterEach(() => {
  vi.unstubAllGlobals();
  taskStore.reset();
});

describe('task store', () => {
  it('knows nothing before the backend has answered', async () => {
    const store = createTaskStore();
    expect(store.getState()).toMatchObject({ current: false });
    reply({ tasks: [task()], next: null });
    await store.load();
    expect(store.getState().current).toBe(true);
    expect(store.getState().tasks?.size).toBe(1);
  });

  it('keeps the newest of each task, whatever arrives last', async () => {
    const store = createTaskStore();
    store.apply(task({ version: 3, state: 'completed' }));
    store.apply(task({ version: 2, state: 'running' }));
    store.apply(task({ id: 'two' }));
    reply({ tasks: [task({ version: 1 })], next: null });
    await store.load();
    const { tasks } = store.getState();
    expect(tasks?.get('one')?.state).toBe('completed');
    expect(tasks?.has('two')).toBe(true);
  });

  it('adds older finished tasks to those that it has', async () => {
    const store = createTaskStore();
    reply({ tasks: [task()], next: 'one' });
    await store.load();
    const fetched = reply({ tasks: [task({ id: 'old' })], next: null });
    await store.loadOlder();
    expect(fetched).toHaveBeenCalledWith(
      '/api/tasks?before=one',
      expect.anything(),
    );
    expect([...store.getState().tasks!.keys()]).toEqual(['one', 'old']);
    expect(store.getState().older).toBeUndefined();
  });

  it('is out of date without a connection, and ignores a late list', async () => {
    const store = createTaskStore();
    reply({ tasks: [task()], next: null });
    const loading = store.load();
    store.disconnect();
    await loading;
    expect(store.getState()).toMatchObject({ current: false });
    expect(store.getState().tasks).toBeUndefined();
    await store.load();
    store.disconnect();
    expect(store.getState().tasks?.size).toBe(1);
    expect(store.getState().current).toBe(false);
  });

  it('drops what was deleted, also while it was not connected', async () => {
    const store = createTaskStore();
    const tasks = [task(), task({ id: 'two' }), task({ id: 'three' })];
    reply({ tasks, next: null });
    await store.load();
    store.remove(['two']);
    expect([...store.getState().tasks!.keys()]).toEqual(['one', 'three']);
    store.disconnect();
    // From a live event that comes before the list.
    store.apply(task({ id: 'new' }));
    reply({ tasks: [task()], next: null });
    await store.load();
    expect([...store.getState().tasks!.keys()]).toEqual(['one', 'new']);
  });

  it('can still reach older tasks when the last listed one is gone', async () => {
    const store = createTaskStore();
    reply({ tasks: [task(), task({ id: 'two' })], next: 'two' });
    await store.load();
    reply({ tasks: [task()], next: 'one' });
    store.remove(['two']);
    await vi.waitFor(() => {
      expect(store.getState().older).toBe('one');
    });
    expect([...store.getState().tasks!.keys()]).toEqual(['one']);
  });

  it('forgets everything at sign-out', () => {
    const store = createTaskStore();
    store.apply(task());
    store.show({ assigneeId: 'agent-02', demo: true });
    store.reset();
    expect(store.getState().tasks).toBeUndefined();
    expect(store.getState().view).toMatchObject({
      assigneeId: '',
      demo: false,
    });
  });
});

describe('task requests', () => {
  it.each([
    [401, {}, 'signed_out'],
    [403, {}, 'signed_out'],
    [409, { error: 'outdated' }, 'outdated'],
    [409, { error: 'too_many_tasks' }, 'too_many'],
    [423, {}, 'paused'],
    [500, {}, 'unreachable'],
    [200, { state: 'completed' }, 'unreachable'],
  ])('turn status %i with %j into %s', async (status, body, failure) => {
    reply(body, status);
    expect(await startTask(task(), 'token')).toBe(failure);
  });

  it('send exactly the version that was shown, with the token', async () => {
    const fetched = reply(task({ version: 5 }));
    await startTask(task({ version: 4 }), 'token');
    expect(fetched).toHaveBeenCalledWith(
      '/api/tasks/one/start',
      expect.objectContaining({
        method: 'POST',
        body: '{"version":4}',
        headers: expect.objectContaining({ 'x-csrf-token': 'token' }) as object,
      }),
    );
  });

  it('refuse details that are not valid', async () => {
    reply({ task: task(), executions: [{ attempt: 1 }] });
    expect(await loadTask('one')).toBe('unreachable');
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    const added = { ...task(), language: 'en-GB', start: true } as const;
    expect(await addTask(added, 'token')).toBe('unreachable');
  });
});

describe('deadlines', () => {
  it('stay the same moment through the field', () => {
    const time = new Date(2030, 2, 9, 7, 5).getTime();
    expect(toDateField(time)).toBe('2030-03-09T07:05');
    expect(fromDateField(toDateField(time))).toBe(time);
    expect(toDateField(null)).toBe('');
    expect(fromDateField('')).toBeNull();
  });

  it('are overdue only while the task is open', () => {
    const show = (change: Partial<Task>) =>
      renderToStaticMarkup(
        createElement(TaskBoard, { tasks: [task(change)], demo: false }),
      );
    expect(show({ dueAt: 1 })).toContain('Overdue');
    expect(show({ dueAt: 1, state: 'completed' })).not.toContain('Overdue');
    expect(show({ dueAt: Date.now() + 60_000 })).not.toContain('Overdue');
  });
});

describe('real tasks', () => {
  const render = () => ({
    board: renderToStaticMarkup(
      createElement(TaskBoard, {
        tasks: [...(taskStore.getState().tasks?.values() ?? [])],
        demo: false,
      }),
    ),
    profile: renderToStaticMarkup(
      createElement(EmployeeProfile, {
        selectedId: 'agent-01',
        followed: false,
        onFollow: () => {},
      }),
    ),
    indicators: renderToStaticMarkup(createElement(Indicators)),
  });

  it('are the same on the board, in the profile and in the indicators', async () => {
    reply({
      tasks: [
        task({ state: 'running' }),
        task({ id: 'two', title: 'Done one', state: 'completed' }),
        task({ id: 'three', title: 'Failed one', state: 'failed' }),
      ],
      next: null,
    });
    await taskStore.load();
    const { board, profile, indicators } = render();
    expect(board).toContain('Plan &lt;the&gt; week');
    expect(board).not.toContain('Demo');
    expect(profile).toContain('Plan &lt;the&gt; week');
    expect(profile).toMatch(/(Completed: Done one|Failed: Failed one)/);
    expect(indicators).toMatch(/In progress<\/dt><dd>1</);
  });

  it('are not counted while they may be out of date', async () => {
    reply({ tasks: [task({ state: 'running' })], next: null });
    await taskStore.load();
    taskStore.disconnect();
    expect(render().indicators).not.toMatch(/In progress<\/dt><dd>1</);
  });

  it('say why they wait or have stopped', () => {
    const { problems } = enGB.tasks;
    const text = (state: string, problem?: Task['problem']) =>
      taskProblemText(enGB, { state, problem });
    expect(text('waiting_input', 'paused')).toBe(problems.paused);
    expect(text('queued', 'interrupted')).toBe(problems.repeated);
    expect(text('waiting_input', 'interrupted')).toBe(problems.interrupted);
    expect(text('failed', 'timeout')).toBe(enGB.chat.problems.timeout);
    expect(text('cancelled', 'cancelled')).toBeUndefined();
    expect(text('draft')).toBeUndefined();
  });
});
