import { INITIAL_TEAM, type LiveEvent, type Queue } from '@office/shared';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Indicators } from '../app/Indicators.tsx';
import { eventStore } from '../events/eventStore.ts';
import { ActivityPanel } from '../events/ActivityPanel.tsx';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { EmployeeDirectory } from '../people/EmployeeDirectory.tsx';
import { EmployeeProfile } from '../people/EmployeeProfile.tsx';
import {
  cancelQueue,
  FIRST_RETRY,
  LONGEST_RETRY,
  watchLive,
} from '../services/live.ts';
import { liveStore, workOf } from './liveStore.ts';
import { QueueBar } from './QueueBar.tsx';

const QUEUE: Queue = [
  { agentId: 'agent-01', state: 'writing' },
  { agentId: 'agent-02', state: 'waiting' },
  { agentId: 'agent-03', state: 'waiting' },
];

describe('live connection', () => {
  class FakeSocket {
    static all: FakeSocket[] = [];
    onmessage: ((message: { data: string }) => void) | undefined;
    onclose: (() => void) | undefined;
    readonly url: string;
    constructor(url: URL) {
      this.url = url.href;
      FakeSocket.all.push(this);
    }
    close() {
      this.onclose?.();
    }
    receive(value: unknown) {
      this.onmessage?.({ data: JSON.stringify(value) });
    }
  }
  const snapshot: LiveEvent = {
    type: 'snapshot',
    control: { paused: false },
    queue: QUEUE,
    approvals: [],
    activity: [],
  };

  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.all = [];
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('window', { location: { href: 'http://127.0.0.1:5173/#/' } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function watch() {
    const events: LiveEvent[] = [];
    const onLost = vi.fn();
    const stop = watchLive({ onEvent: (event) => events.push(event), onLost });
    return { events, onLost, stop, socket: () => FakeSocket.all.at(-1)! };
  }

  it('uses the address of the page', () => {
    const { events, socket } = watch();
    expect(socket().url).toBe('ws://127.0.0.1:5173/api/events');
    socket().receive(snapshot);
    expect(events).toEqual([snapshot]);
  });

  it('connects again, more and more slowly', () => {
    const { onLost, socket } = watch();
    const waits: number[] = [];
    for (let count = 0; count < 6; count++) {
      const before = FakeSocket.all.length;
      socket().close();
      let waited = 0;
      while (FakeSocket.all.length === before) {
        vi.advanceTimersByTime(FIRST_RETRY);
        waited += FIRST_RETRY;
      }
      waits.push(waited);
    }
    expect(waits.slice(0, 3)).toEqual([1_000, 2_000, 4_000]);
    expect(waits.at(-1)).toBe(LONGEST_RETRY);
    expect(onLost).toHaveBeenCalledTimes(6);
  });

  it.each([
    { type: 'run', tool: 'shell' },
    { type: 'control', control: { paused: true } },
    { type: 'approvals', approvals: [{ id: 'one' }] },
    {
      type: 'activity',
      activity: { id: 'a', at: 1, agentId: 'x', event: 'approval-denied' },
    },
    { type: 'queue', queue: [{ agentId: 'agent-01', state: 'x' }] },
    { type: 'activity', activity: { event: 'request-started' } },
    { type: 'chat', agentId: 'agent-01', event: { type: 'text' } },
  ])('starts anew after something invalid', (value) => {
    const { events, onLost, socket } = watch();
    socket().receive(value);
    expect(events).toEqual([]);
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it('ends for good when the office closes', () => {
    const { onLost, stop } = watch();
    stop();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(onLost).not.toHaveBeenCalled();
  });

  it('cancels everything with the CSRF token', async () => {
    const mock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response('', { status: 403 }))
      .mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', mock);
    expect(await cancelQueue('token')).toBe(true);
    const [url, init] = mock.mock.calls[0]!;
    expect(url).toBe('/api/queue/cancel');
    expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
    expect(await cancelQueue('token')).toBe(false);
    expect(await cancelQueue('token')).toBe(false);
  });
});

describe('the queue in the interface', () => {
  afterEach(() => {
    liveStore.reset();
  });
  const render = (element: ReactNode, locale: Locale = 'en-GB') =>
    renderToStaticMarkup(
      createElement(I18nContext, { value: I18N[locale] }, element),
    );

  it('counts places only among those who wait', () => {
    expect(workOf(QUEUE, 'agent-01')).toEqual({ state: 'writing' });
    expect(workOf(QUEUE, 'agent-03')).toEqual({
      state: 'waiting',
      position: 2,
    });
    expect(workOf(QUEUE, 'agent-04')).toBeUndefined();
    expect(workOf(undefined, 'agent-01')).toBeUndefined();
  });

  it('shows everyone in order, each with a way to cancel', () => {
    expect(render(createElement(QueueBar))).toBe('');
    liveStore.set({ queue: QUEUE });
    const markup = render(createElement(QueueBar));
    const at = ['Sophie', 'Will', 'Julia'].map((name) =>
      markup.indexOf(`aria-label="Cancel the request to ${name}"`),
    );
    expect(at.every((index) => index > 0)).toBe(true);
    expect(at).toEqual(at.toSorted((one, other) => one - other));
    expect(markup).toContain('number 2 in line');
    expect(markup).toContain('Cancel all');
    expect(render(createElement(QueueBar), 'pt-BR')).toContain(
      'número 2 na fila',
    );
    liveStore.set({ queue: QUEUE.slice(0, 1) });
    expect(render(createElement(QueueBar))).not.toContain('Cancel all');
  });

  it('marks employees in the directory, the profile and the count', () => {
    const directory = createElement(EmployeeDirectory, {
      selectedId: null,
      onSelect: () => {},
    });
    const profile = (selectedId: string) =>
      createElement(EmployeeProfile, { selectedId });
    const [, , , fourth] = INITIAL_TEAM.employees;
    // Not known without a connection.
    expect(render(directory)).not.toContain('work-status');
    expect(render(profile('agent-01'))).not.toContain('No request now');
    liveStore.set({ queue: QUEUE });
    expect(render(directory).match(/class="work-status"/g)).toHaveLength(3);
    expect(render(profile('agent-01'))).toContain('Writing…');
    expect(render(profile('agent-02'))).toContain('number 1 in line');
    expect(render(profile(fourth!.id))).toContain('No request now');
    expect(render(createElement(Indicators))).toMatch(
      /Working<\/dt><dd>1<\/dd>/,
    );
  });

  it('puts employees and reasons into the activity feed', () => {
    const base = { at: 1, agentId: 'agent-02' } as const;
    eventStore.addActivity([
      { ...base, id: 'x', event: 'request-answered' },
      { ...base, id: 'y', event: 'request-failed', problem: 'timeout' },
      { ...base, id: 'z', event: 'request-failed', problem: 'unavailable' },
    ]);
    const markup = render(createElement(ActivityPanel));
    expect(markup).toContain('Will answered');
    expect(markup).toContain('Will could not answer. The answer took too long');
    expect(markup).toContain('The AI service does not answer');
    expect(render(createElement(ActivityPanel), 'pt-BR')).toContain(
      'Will respondeu',
    );
  });
});
