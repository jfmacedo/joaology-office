import type { Meeting, Minutes } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../auth/useSession.ts';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import { enGB } from '../i18n/en-GB.ts';
import type { Locale } from '../i18n/locales.ts';
import { workOf } from '../live/liveStore.ts';
import { MeetingsPage } from '../pages/MeetingsPage.tsx';
import {
  addActionTasks,
  loadMeetings,
  proposeMeeting,
  startMeeting,
  stopMeeting,
} from '../services/meetings.ts';
import { MeetingMinutes } from './MeetingMinutes.tsx';
import { createMeetingStore, meetingStore } from './meetingStore.ts';
import { agendaOf, meetingProblemText, speakingOrder } from './meetingText.ts';

const meeting = (change: Partial<Meeting> = {}): Meeting => ({
  id: 'one',
  title: 'Lisbon <b>',
  purpose: 'Agree',
  agenda: ['Costs'],
  participants: ['agent-01', 'agent-02'],
  taskId: null,
  state: 'draft',
  version: 1,
  spoken: 0,
  turns: 6,
  closing: false,
  ceoMode: 'observe',
  remarks: 0,
  answers: 0,
  asked: [],
  createdAt: 1,
  updatedAt: 1,
  ...change,
});
const limits = {
  fewestParticipants: 2,
  mostParticipants: 6,
  mostTurns: 6,
  mostAgendaPoints: 5,
  mostRunning: 1,
  mostRemarks: 10,
  mostAnswers: 6,
  longestRemark: 300,
};
const minutes: Minutes = {
  summary: 'They <i>agreed</i>.',
  decisions: [{ text: 'At most 900', from: [1, 2] }],
  questions: [],
  actions: [
    {
      position: 0,
      assigneeId: 'agent-02',
      title: 'Budget',
      description: 'For May',
      from: [2],
    },
    {
      position: 1,
      assigneeId: 'agent-01',
      title: 'Itinerary',
      description: 'Five days',
      from: [1],
      taskId: 'task',
    },
  ],
  agentId: 'agent-01',
  model: 'test:1',
  simulated: true,
  condensed: false,
  at: 1,
};

const reply = (body: unknown, status = 200) => {
  const fetched = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    () =>
      Promise.resolve(
        new Response(status === 204 ? null : JSON.stringify(body), { status }),
      ),
  );
  vi.stubGlobal('fetch', fetched);
  return fetched;
};
const load = async (...meetings: Meeting[]) => {
  reply({ meetings, limits, proposers: ['agent-01'], next: null });
  await meetingStore.load();
};
const session = {
  csrfToken: 'token',
  refresh: () => Promise.resolve(),
  signOut: () => Promise.resolve(),
} as never;
const render = (element: React.ReactElement, locale: Locale = 'en-GB') =>
  renderToStaticMarkup(
    createElement(
      I18nContext,
      { value: I18N[locale] },
      createElement(SessionContext, { value: session }, element),
    ),
  );

afterEach(() => {
  vi.unstubAllGlobals();
  meetingStore.reset();
});

describe('the meetings page', () => {
  it('says that nothing is known before the backend has answered', () => {
    expect(render(createElement(MeetingsPage))).toContain(
      enGB.tasks.unknownTitle,
    );
  });

  it.each([
    ['en-GB', 'New meeting', 'Waiting for you'],
    ['pt-BR', 'Nova reunião', 'Aguardando você'],
  ] as const)('lists the meetings in %s', async (locale, create, state) => {
    await load(meeting({ state: 'waiting', problem: 'paused' }));
    const markup = render(createElement(MeetingsPage), locale);
    expect(markup).toContain(create);
    expect(markup).toContain(state);
    expect(markup).toContain('Lisbon &lt;b&gt;');
    expect(markup).toContain('Sophie, Will');
  });

  it.each([
    [
      'draft',
      {},
      ['Close', 'Delete…', 'Cancel meeting', 'Edit meeting', 'Start meeting'],
    ],
    [
      'running',
      { spoken: 0 },
      ['Close', 'Delete…', 'Cancel meeting', 'Pause meeting'],
    ],
    [
      'running',
      { spoken: 1 },
      [
        'Close',
        'Delete…',
        'Cancel meeting',
        'Pause meeting',
        'End with minutes',
      ],
    ],
    [
      'waiting',
      { spoken: 6, closing: true },
      ['Close', 'Delete…', 'Cancel meeting', 'Write the minutes'],
    ],
    ['completed', { spoken: 6, closing: true }, ['Close', 'Delete…']],
    ['cancelled', {}, ['Close', 'Delete…']],
  ] as const)('offers for a %s one %j only this', async (state, more, all) => {
    await load(meeting({ state, ...more }));
    meetingStore.show({ kind: 'meeting', id: 'one' });
    const markup = render(createElement(MeetingsPage));
    const actions = markup.slice(markup.lastIndexOf('confirm-actions'));
    expect(
      [...actions.matchAll(/<button[^>]*>([^<]*)/g)].map(([, text]) => text),
    ).toEqual(all);
  });

  it('shows who proposed it and why', async () => {
    await load(
      meeting({ proposal: { agentId: 'agent-01', reason: 'Two <views>' } }),
    );
    meetingStore.show({ kind: 'meeting', id: 'one' });
    const markup = render(createElement(MeetingsPage));
    expect(markup).toContain('Sophie proposes this meeting.');
    expect(markup).toContain('Two &lt;views&gt;');
    expect(markup).toContain('Decline');
  });

  it('takes the limits of the form from the backend', async () => {
    reply({
      meetings: [],
      proposers: [],
      next: null,
      limits: { ...limits, mostParticipants: 3, mostAgendaPoints: 9 },
    });
    await meetingStore.load();
    meetingStore.show({ kind: 'new', agentId: 'agent-02' });
    const markup = render(createElement(MeetingsPage));
    expect(markup).toContain('Choose 2 to 3 employees.');
    expect(markup).toContain('at most 9');
    expect(markup.match(/checked=""/g)).toHaveLength(1);
  });
});

describe('minutes', () => {
  it('choose no action item by themselves, and link made tasks', () => {
    const markup = render(
      createElement(MeetingMinutes, {
        minutes,
        busy: false,
        onAddTasks: () => undefined,
      }),
    );
    expect(markup).toContain('They &lt;i&gt;agreed&lt;/i&gt;.');
    expect(markup).toContain('(based on 1, 2)');
    expect(markup).not.toContain('checked=""');
    expect(markup.match(/type="checkbox"/g)).toHaveLength(1);
    expect(markup).toContain('Open the task');
    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>Make tasks/);
    expect(markup).toContain(enGB.chat.simulated);
  });
});

describe('the meeting store', () => {
  it('ignores older news, and drops everything when signing out', async () => {
    const store = createMeetingStore();
    reply({
      meetings: [meeting({ version: 3 })],
      limits,
      proposers: [],
      next: null,
    });
    await store.load();
    store.apply(meeting({ version: 2, title: 'Old' }));
    expect(store.getState().meetings?.get('one')?.version).toBe(3);
    store.reset();
    expect(store.getState().meetings).toBeUndefined();
  });

  it('adds older ended meetings, and drops deleted ones', async () => {
    const store = createMeetingStore();
    const page = { limits, proposers: [] };
    reply({ ...page, meetings: [meeting()], next: 'one' });
    await store.load();
    const fetched = reply({
      ...page,
      meetings: [meeting({ id: 'old' })],
      next: null,
    });
    await store.loadOlder();
    expect(fetched).toHaveBeenCalledWith(
      '/api/meetings?before=one',
      expect.anything(),
    );
    expect([...store.getState().meetings!.keys()]).toEqual(['one', 'old']);
    expect(store.getState().older).toBeUndefined();
    store.remove(['one']);
    expect([...store.getState().meetings!.keys()]).toEqual(['old']);
  });

  it('ignores an answer from before the connection was lost', async () => {
    const store = createMeetingStore();
    reply({ meetings: [meeting()], limits, proposers: [], next: null });
    const loading = store.load();
    store.disconnect();
    await loading;
    expect(store.getState().meetings).toBeUndefined();
  });
});

describe('requests for meetings', () => {
  it('send what was seen, with the token', async () => {
    const fetched = reply(meeting({ state: 'running', version: 2 }));
    await startMeeting(meeting(), 'token');
    const [url, init] = fetched.mock.calls[0]!;
    expect(url).toBe('/api/meetings/one/start');
    expect(init?.body).toBe('{"version":1}');
    expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
  });

  it('refuse an answer that is not valid', async () => {
    reply({ meetings: [{ ...meeting(), state: 'approved' }], limits });
    expect(await loadMeetings()).toBe('unreachable');
    const details = { meeting: meeting(), contributions: [{ number: 'x' }] };
    reply(details);
    expect(await addActionTasks('one', [0], 'token')).toBe('unreachable');
  });

  it.each([
    [401, 'not_authenticated', 'signed_out'],
    [423, 'office_paused', 'paused'],
    [409, 'meeting_running', 'running'],
    [409, 'too_many_meetings', 'too_many'],
    [409, 'not_available', 'not_allowed'],
    [409, 'outdated', 'outdated'],
    [500, 'internal_error', 'unreachable'],
  ])('explain %i %s', async (status, error, failure) => {
    reply({ error }, status);
    expect(await startMeeting(meeting(), 'token')).toBe(failure);
  });

  it('can stop a proposal, and read why none is needed', async () => {
    reply(undefined, 204);
    expect(await stopMeeting('one', 'token')).toBeUndefined();
    reply({ reason: 'I can do it.' });
    expect(
      await proposeMeeting(
        { id: 'one', taskId: 'two', language: 'en-GB' },
        'token',
      ),
    ).toEqual({ reason: 'I can do it.' });
  });
});

describe('texts of a meeting', () => {
  it('read one point from each line', () => {
    expect(agendaOf(' Costs \n\n Words\n')).toEqual(['Costs', 'Words']);
  });

  it('put the leader first', () => {
    expect(speakingOrder(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    expect(speakingOrder(['a'], 'x')).toEqual(['a']);
  });

  it('explain every problem in both languages', () => {
    for (const { t } of Object.values(I18N)) {
      for (const problem of [
        'invalid_minutes',
        'not_shared',
        'paused',
        'unavailable',
        'timeout',
      ] as const) {
        expect(meetingProblemText(t, problem)).toBeTruthy();
      }
      expect(meetingProblemText(t, undefined)).toBeUndefined();
    }
  });

  it('know from the queue who speaks', () => {
    const queue = [
      { agentId: 'agent-01', state: 'writing', meetingId: 'one' } as const,
    ];
    expect(workOf(queue, 'agent-01')).toEqual({
      state: 'writing',
      meetingId: 'one',
    });
  });
});
