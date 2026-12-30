import type { AgentActivity } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { filterActivity, FILTERS } from './activityFilters.ts';
import {
  createEventStore,
  MAX_ACTIVITY,
  MAX_NOTICES,
  type ActivityEntry,
} from './eventStore.ts';
import { NoticeList } from './NotificationCenter.tsx';

function newStore() {
  let time = 0;
  return createEventStore(() => ++time);
}

const eventsOf = (list: readonly { event: string }[]) =>
  list.map(({ event }) => event);

describe('activity', () => {
  it('records only changes of the backend, newest first', () => {
    const store = newStore();
    for (const state of [
      'connected',
      'connected',
      'unavailable',
      'unavailable',
      'connected',
    ] as const) {
      store.reportBackend(state);
    }
    expect(eventsOf(store.getState().activity)).toEqual([
      'backend-restored',
      'backend-lost',
      'backend-connected',
    ]);
  });

  it('joins the same event in a row, but not after something else', () => {
    const store = newStore();
    store.reportViewFailure();
    store.reportViewFailure();
    store.reportCharactersFailure();
    store.reportViewFailure();
    const { activity } = store.getState();
    expect(activity.map(({ count }) => count)).toEqual([1, 1, 2]);
    expect(new Set(activity.map(({ id }) => id)).size).toBe(3);
  });

  it('drops the oldest entries', () => {
    const store = newStore();
    for (let index = 0; index < MAX_ACTIVITY + 5; index++) {
      // Two kinds in turn, because the same event in a row is joined.
      const kind = index % 2 ? 'task' : 'system';
      store.record({ kind, level: 'info', event: 'backend-connected' });
    }
    const { activity } = store.getState();
    expect(activity).toHaveLength(MAX_ACTIVITY);
    expect(activity[0]?.id).toBe(MAX_ACTIVITY + 5);
  });

  it('filters by kind, and errors of every kind', () => {
    const entry = (
      id: number,
      change: Partial<Pick<ActivityEntry, 'kind' | 'level'>>,
    ) => ({
      id,
      at: id,
      kind: 'system' as const,
      level: 'info' as const,
      event: 'backend-connected' as const,
      count: 1,
      ...change,
    });
    const entries = [
      entry(1, {}),
      entry(2, { kind: 'task', level: 'error' }),
      entry(3, { kind: 'conversation' }),
      entry(4, { kind: 'meeting' }),
      entry(5, { kind: 'approval' }),
    ];
    const found = Object.fromEntries(
      FILTERS.map((filter) => [
        filter,
        filterActivity(entries, filter).map(({ id }) => id),
      ]),
    );
    expect(found).toEqual({
      all: [1, 2, 3, 4, 5],
      tasks: [2],
      conversations: [3],
      meetings: [4],
      approvals: [5],
      system: [1],
      errors: [2],
    });
  });
});

describe('activity of employees', () => {
  const activity = (
    id: string,
    at: number,
    change: Partial<AgentActivity> = {},
  ): AgentActivity => ({
    id,
    at,
    agentId: 'agent-01',
    event: 'request-started',
    ...change,
  });

  it('adds each one once, newest first', () => {
    const store = newStore();
    store.reportBackend('connected');
    store.addActivity([activity('a', 10), activity('b', 20)]);
    // The snapshot after a lost connection.
    store.addActivity([
      activity('a', 10),
      activity('b', 20),
      activity('c', 30, { event: 'request-failed', problem: 'timeout' }),
    ]);
    const { activity: entries } = store.getState();
    expect(entries.map(({ at }) => at)).toEqual([30, 20, 10, 1]);
    expect(entries[0]).toMatchObject({
      kind: 'conversation',
      level: 'error',
      problem: 'timeout',
    });
    expect(new Set(entries.map(({ id }) => id)).size).toBe(4);
    expect(store.getState().notices).toEqual([]);
  });

  it('shows tasks with their kind, and never needs their title', () => {
    const store = createEventStore();
    store.addActivity([
      {
        id: 'task',
        at: 5,
        agentId: 'agent-01',
        taskId: 'one',
        event: 'task-failed',
        problem: 'cut_off',
      },
    ]);
    expect(store.getState().activity[0]).toMatchObject({
      kind: 'task',
      level: 'error',
      event: 'task-failed',
      taskId: 'one',
      problem: 'cut_off',
    });
  });

  it('is limited like everything else', () => {
    const store = newStore();
    store.addActivity(
      Array.from({ length: 300 }, (_, at) => activity(String(at), at)),
    );
    const { activity: entries } = store.getState();
    expect(entries).toHaveLength(MAX_ACTIVITY);
    expect(entries[0]!.at).toBe(299);
  });
});

describe('notifications', () => {
  it('stays quiet when everything starts normally', () => {
    const store = newStore();
    store.reportBackend('connected');
    expect(store.getState().notices).toEqual([]);
  });

  it('shows a repeated problem once, with a count, as unread again', () => {
    const store = newStore();
    store.reportBackend('connected');
    store.reportBackend('unavailable');
    store.markAllRead();
    store.reportBackend('connected');
    store.reportBackend('unavailable');
    const { notices } = store.getState();
    expect(notices.map(({ key, count, read }) => [key, count, read])).toEqual([
      ['backend-unavailable', 2, false],
      ['backend-restored', 1, false],
    ]);
  });

  it('marks one or all as read, and clears without touching activity', () => {
    const store = newStore();
    store.reportViewFailure();
    store.reportCharactersFailure();
    const [first] = store.getState().notices;
    store.markRead(first!.id);
    expect(store.getState().notices.map(({ read }) => read)).toEqual([
      true,
      false,
    ]);
    store.markAllRead();
    expect(store.getState().notices.every(({ read }) => read)).toBe(true);
    store.clearNotices();
    expect(store.getState().notices).toEqual([]);
    expect(store.getState().activity).toHaveLength(2);
  });

  it('limits how many are kept', () => {
    const store = newStore();
    for (let index = 0; index < MAX_NOTICES + 5; index++) {
      store.notify({ key: String(index), level: 'info', event: 'demo-failed' });
    }
    expect(store.getState().notices).toHaveLength(MAX_NOTICES);
  });

  it('labels examples and keeps them out of the activity', () => {
    const store = newStore();
    store.showExamples();
    store.showExamples();
    const { activity, notices } = store.getState();
    expect(activity).toEqual([]);
    expect(notices).toHaveLength(3);
    expect(notices.every(({ demo, count }) => demo && count === 2)).toBe(true);
    const markup = renderToStaticMarkup(
      createElement(NoticeList, { notices, unread: 3 }),
    );
    expect(markup.match(/>Demo</g)).toHaveLength(3);
  });

  it('tells subscribers until they leave', () => {
    const store = newStore();
    let calls = 0;
    const leave = store.subscribe(() => calls++);
    store.showExamples();
    const before = calls;
    leave();
    store.clearNotices();
    expect(before).toBeGreaterThan(0);
    expect(calls).toBe(before);
  });
});
