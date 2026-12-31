import {
  isAgentStates,
  type AgentStates,
  type LiveEvent,
  type Queue,
  type QueueState,
} from '@office/shared';
import { describe, expect, it } from 'vitest';
import { createPresence, roleIn } from './presence.ts';

const settle = () => new Promise((resolve) => setImmediate(resolve));
const wait = (time: number) =>
  new Promise((resolve) => setTimeout(resolve, time));

function setUp(showOutcome = 10_000) {
  const now = { queue: [] as Queue, paused: false };
  const published: AgentStates[] = [];
  const presence = createPresence({
    queue: () => now.queue,
    isPaused: () => now.paused,
    onChange: (states) => published.push(states),
    showOutcome,
    showError: showOutcome,
  });
  let id = 0;
  return {
    presence,
    published,
    now,
    queue: (state?: QueueState, agentId = 'agent-01') => {
      now.queue = state ? [{ agentId, state }] : [];
      presence.follow({ type: 'queue', queue: now.queue });
    },
    pause: (paused: boolean) => {
      now.paused = paused;
      presence.follow({ type: 'control', control: { paused: false } });
    },
    end: (
      event: 'request-answered' | 'request-cancelled' | 'request-failed',
      agentId = 'agent-01',
    ) => {
      const activity: LiveEvent = {
        type: 'activity',
        activity: {
          id: String(id++),
          at: 1,
          agentId,
          event,
          ...(event === 'request-failed' && { problem: 'timeout' }),
        },
      };
      presence.follow(activity);
    },
    of: (agentId: string) =>
      presence.current().agents.find((one) => one.agentId === agentId),
    shown: () =>
      published.map(
        ({ agents }) =>
          agents.find(({ agentId }) => agentId === 'agent-01')?.state,
      ),
  };
}

describe('presence', () => {
  it('follows a request without a gap, and is free again afterwards', async () => {
    const { queue, end, published, shown, of } = setUp(30);
    expect(of('agent-01')).toEqual({ agentId: 'agent-01', state: 'available' });
    for (const state of ['waiting', 'reading', 'writing'] as const) {
      queue(state);
      await settle();
    }
    // Reported one after the other, but nobody is free in between.
    queue();
    end('request-answered');
    await settle();
    await wait(50);
    expect(shown()).toEqual([
      'queued',
      'thinking',
      'working',
      'completed',
      'available',
    ]);
    const revisions = published.map(({ revision }) => revision);
    expect(revisions).toEqual(revisions.toSorted((a, b) => a - b));
    expect(new Set(revisions).size).toBe(revisions.length);
    expect(published.every((one) => one.agents.length === 7)).toBe(true);
    expect(published.every(isAgentStates)).toBe(true);
  });

  it('names cancellations and problems', () => {
    const { end, of } = setUp();
    end('request-cancelled');
    end('request-failed', 'agent-02');
    expect(of('agent-01')?.state).toBe('cancelled');
    expect(of('agent-02')).toMatchObject({
      state: 'error',
      problem: 'timeout',
    });
  });

  it('says nothing when nothing has changed', async () => {
    const { queue, published } = setUp();
    queue('reading');
    queue('reading');
    await settle();
    queue('reading');
    await settle();
    expect(published).toHaveLength(1);
  });

  it('forgets a result when the next request comes', async () => {
    const { queue, end, of } = setUp(20);
    end('request-failed');
    queue('waiting');
    expect(of('agent-01')?.state).toBe('queued');
    queue('writing');
    await wait(40);
    expect(of('agent-01')?.state).toBe('working');
  });

  it('is paused for everyone, until the office goes on', async () => {
    const { queue, pause, end, of, shown } = setUp();
    queue('writing');
    pause(true);
    queue();
    end('request-cancelled');
    await settle();
    expect(of('agent-01')?.state).toBe('paused');
    expect(of('agent-07')?.state).toBe('paused');
    pause(false);
    // At once for everyone, also for the one who was stopped.
    expect(shown()).toEqual(['paused', 'available']);
    expect(of('agent-07')?.state).toBe('available');
  });

  it('comes back the same after every pause', async () => {
    const { queue, pause, end, shown, published } = setUp();
    for (let cycle = 0; cycle < 5; cycle++) {
      queue('writing');
      await settle();
      pause(true);
      queue();
      end(cycle % 2 ? 'request-failed' : 'request-cancelled');
      await settle();
      pause(false);
      await settle();
      expect(shown().slice(-3)).toEqual(['working', 'paused', 'available']);
      expect(
        published.at(-1)!.agents.every(({ state }) => state === 'available'),
      ).toBe(true);
    }
  });

  it('forgets results when the CEO signs out', () => {
    const { presence, end, of } = setUp();
    end('request-answered');
    presence.clear();
    expect(of('agent-01')?.state).toBe('available');
  });

  it.each([
    undefined,
    { revision: 1 },
    { revision: 1.5, agents: [] },
    { revision: 1, agents: [{ agentId: 'agent-01', state: 'idle' }] },
    { revision: 1, agents: [{ state: 'working' }] },
  ])('is refused by pages if it is not valid', (value) => {
    expect(isAgentStates(value)).toBe(false);
  });

  it('follow the tasks too, with a pause and a request before them', async () => {
    const now = { queue: [] as Queue, paused: false };
    const queued = new Set(['agent-01']);
    const presence = createPresence({
      queue: () => now.queue,
      isPaused: () => now.paused,
      onChange: () => undefined,
      hasQueuedTask: (agentId) => queued.has(agentId),
      showOutcome: 10_000,
    });
    const state = () => presence.current().agents[0];
    const end = (event: 'task-completed' | 'task-failed') => {
      presence.follow({
        type: 'activity',
        activity: {
          id: event,
          at: 1,
          agentId: 'agent-01',
          taskId: 'one',
          event,
          ...(event === 'task-failed' && { problem: 'cut_off' }),
        },
      });
    };
    expect(state()?.state).toBe('queued');
    now.queue = [{ agentId: 'agent-01', taskId: 'one', state: 'writing' }];
    expect(state()?.state).toBe('working');
    now.queue = [];
    end('task-completed');
    expect(state()?.state).toBe('completed');
    end('task-failed');
    // This reason is only for tasks, and stands on the task itself.
    expect(state()).toEqual({ agentId: 'agent-01', state: 'error' });
    now.paused = true;
    expect(state()?.state).toBe('paused');
    presence.clear();
    now.paused = false;
    queued.clear();
    await settle();
    expect(state()?.state).toBe('available');
  });
});

describe('the role in a meeting', () => {
  const room = { id: 'one', running: true, closing: false };
  const entry = (
    agentId: string,
    state: QueueState,
    meetingId?: string,
  ): Queue[number] => ({ agentId, state, ...(meetingId && { meetingId }) });
  const roles = (queue: Queue, change = {}) =>
    ['a', 'b'].map((id) => roleIn({ ...room, ...change }, queue, id));

  it('comes only from the queue and the meeting', () => {
    expect(roles([])).toEqual(['waiting', 'waiting']);
    expect(roles([entry('a', 'waiting', 'one')])).toEqual([
      'waiting',
      'waiting',
    ]);
    expect(roles([entry('a', 'reading', 'one')])).toEqual([
      'thinking',
      'waiting',
    ]);
    expect(roles([entry('a', 'writing', 'one')])).toEqual([
      'speaking',
      'listening',
    ]);
    // Nobody speaks while the minutes are written.
    expect(roles([entry('a', 'writing', 'one')], { closing: true })).toEqual([
      'minutes',
      'waiting',
    ]);
    expect(roles([entry('a', 'writing', 'one')], { running: false })).toEqual([
      'waiting',
      'waiting',
    ]);
  });

  it('is never mixed up with other work', () => {
    expect(
      roles([entry('a', 'writing'), entry('b', 'writing', 'two')]),
    ).toEqual(['busy', 'busy']);
  });

  it('is reported with the seat, and people work at their desk in a pause', async () => {
    const now = { queue: [] as Queue, running: true };
    const presence = createPresence({
      queue: () => now.queue,
      isPaused: () => false,
      onChange: () => {},
      room: () => ({
        ...room,
        running: now.running,
        participants: ['agent-02', 'agent-01'],
      }),
    });
    const of = (id: string) =>
      presence.current().agents.find(({ agentId }) => agentId === id)?.meeting;
    expect(of('agent-01')).toEqual({ id: 'one', role: 'waiting', position: 1 });
    expect(of('agent-03')).toBeUndefined();
    expect(isAgentStates(presence.current())).toBe(true);
    now.queue = [entry('agent-01', 'writing')];
    expect(of('agent-01')?.role).toBe('busy');
    now.running = false;
    expect(of('agent-01')).toBeUndefined();
    expect(of('agent-02')?.role).toBe('waiting');
    await settle();
  });
});
