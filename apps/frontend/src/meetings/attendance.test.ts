import type {
  AgentStatus,
  Contribution,
  Meeting,
  MeetingRole,
  Queue,
  Remark,
} from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../auth/useSession.ts';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { liveStore } from '../live/liveStore.ts';
import { signOf, signText, WorkStatus } from '../live/WorkStatus.tsx';
import { MeetingNotice } from '../office/MeetingNotice.tsx';
import { sendRemark, skipAnswer } from '../services/meetings.ts';
import { MeetingDetail } from './MeetingDetail.tsx';
import { MeetingDiscussion } from './MeetingDiscussion.tsx';
import { MeetingRemark } from './MeetingRemark.tsx';
import { meetingStore } from './meetingStore.ts';
import { progressOf } from './meetingText.ts';

const LOCALES = ['en-GB', 'pt-BR'] as const;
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
const meeting = (change: Partial<Meeting> = {}): Meeting => ({
  id: 'one',
  title: 'Lisbon <b>',
  purpose: '',
  agenda: ['Costs'],
  participants: ['agent-01', 'agent-02'],
  taskId: null,
  state: 'running',
  version: 1,
  spoken: 1,
  turns: 6,
  closing: false,
  ceoMode: 'attend',
  remarks: 1,
  answers: 1,
  asked: [],
  createdAt: 1,
  updatedAt: 1,
  ...change,
});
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
const reply = (body: unknown, status = 200) => {
  const fetched = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    () => Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetched);
  return fetched;
};
const load = async (one: Meeting) => {
  reply({ meetings: [one], limits, proposers: [], next: null });
  await meetingStore.load();
};
const status = (role: MeetingRole): AgentStatus => ({
  agentId: 'agent-01',
  state: 'working',
  meeting: { id: 'one', role, position: 0 },
});
const none = () => undefined;

afterEach(() => {
  vi.unstubAllGlobals();
  meetingStore.reset();
  liveStore.reset();
});

describe('the parts in a meeting', () => {
  it('have their own words in both languages, also over the heads', () => {
    for (const locale of LOCALES) {
      const { t } = I18N[locale];
      const texts = (
        ['speaking', 'listening', 'waiting', 'minutes', 'thinking'] as const
      ).map((role) => signText(t, signOf(status(role))));
      expect(new Set(texts).size).toBe(5);
      liveStore.reset();
      liveStore.setStates({ revision: 1, agents: [status('listening')] });
      expect(
        render(createElement(WorkStatus, { personId: 'agent-01' }), locale),
      ).toContain(t.meetingRoles.listening);
    }
  });

  it('never hide other work', () => {
    expect(signOf(status('busy'))).toBe('working');
    expect(signOf({ agentId: 'agent-01', state: 'error' })).toBe('error');
  });

  it('say who speaks, thinks or answers', () => {
    const { t } = I18N['en-GB'];
    const of = (state: Queue[number]['state'], change = {}) =>
      progressOf(t, 'en-GB', meeting(change), [
        { agentId: 'agent-02', state, meetingId: 'one' },
      ]);
    expect(of('waiting')).toBe('Waiting for the AI…');
    expect(of('reading')).toBe('Will is thinking…');
    expect(of('writing')).toBe('Will is speaking…');
    expect(of('writing', { asked: [{ number: 1, agentId: 'agent-02' }] })).toBe(
      'Will is answering you…',
    );
    expect(of('writing', { closing: true })).toContain('minutes');
    expect(of('writing', { state: 'waiting' })).toBeUndefined();
  });
});

describe('what the CEO can say', () => {
  const form = (change: Partial<Meeting> = {}, locale: Locale = 'en-GB') =>
    render(
      createElement(MeetingRemark, { meeting: meeting(change), limits }),
      locale,
    );

  it('is offered to everyone or one participant, with what is left', () => {
    const markup = form();
    expect(markup).toContain('Everyone');
    expect(markup).toContain('Will');
    expect(markup).not.toContain('Julia');
    expect(markup).toContain('maxLength="300"');
    expect(markup).toContain('remarks 9, answers 5');
    expect(markup).toContain('checked=""');
    expect(form({}, 'pt-BR')).toContain('comentários 9, respostas 5');
  });

  it('can still be said without answers left, but not without remarks', () => {
    expect(form({ answers: 6 })).toMatch(/type="checkbox"[^>]*disabled=""/);
    expect(form({ answers: 6 })).not.toContain('checked=""');
    expect(form({ remarks: 10 })).not.toContain('<form');
    expect(form({ ceoMode: 'observe' })).not.toContain('<form');
  });

  it('is sent with its own id and the token', async () => {
    const fetched = reply(meeting());
    const remark = { id: 'x', to: null, text: 'Why?', answer: true };
    await sendRemark('one', remark, 'token');
    const [url, init] = fetched.mock.calls[0]!;
    expect(url).toBe('/api/meetings/one/remarks');
    expect(JSON.parse(init?.body as string)).toEqual(remark);
    expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
    await skipAnswer(meeting({ version: 7 }), 'token');
    expect(fetched.mock.calls[1]?.[1]?.body).toBe('{"version":7}');
  });
});

describe('the discussion', () => {
  const said = (change: Partial<Contribution>): Contribution => ({
    number: 1,
    agentId: 'agent-01',
    text: 'First',
    shortened: false,
    condensed: false,
    model: 'test:1',
    simulated: true,
    at: 1,
    ...change,
  });
  const remark: Remark = {
    id: 'r',
    number: 2,
    to: 'agent-02',
    text: 'Why <i>not</i>?',
    asked: [{ agentId: 'agent-02', state: 'open' }],
    at: 2,
  };
  const show = (change: Partial<Remark> = {}, participants?: string[]) =>
    render(
      createElement(MeetingDiscussion, {
        contributions: [
          said({}),
          said({ number: 3, text: 'Third', answers: 2, condensed: true }),
        ],
        remarks: [{ ...remark, ...change }],
        participants,
        busy: false,
        onAsk: none,
      }),
    );

  it('puts the CEO where the CEO spoke', () => {
    const markup = show();
    const at = (text: string) => markup.indexOf(text);
    expect(at('First')).toBeLessThan(at('You to Will'));
    expect(at('You to Will')).toBeLessThan(at('Third'));
    expect(markup).toContain('Why &lt;i&gt;not');
    expect(markup).toContain('Answers 2');
    expect(markup).toContain('Will has not answered yet.');
    expect(markup).toContain('Your remarks were not.');
  });

  it('offers only those who were not asked', () => {
    expect(show()).not.toContain('<details');
    const markup = show({}, ['agent-01', 'agent-02']);
    expect(markup.match(/<button/g)).toHaveLength(1);
    expect(
      show({ asked: [{ agentId: 'agent-02', state: 'skipped' }] }),
    ).toContain('Without an answer from Will.');
  });
});

describe('the actions of a meeting', () => {
  const actions = (change: Partial<Meeting>) => {
    const markup = render(
      createElement(MeetingDetail, {
        meeting: meeting(change),
        onEdit: none,
        onClose: none,
      }),
    );
    return [
      ...markup
        .slice(markup.lastIndexOf('confirm-actions'))
        .matchAll(/<button[^>]*>([^<]*)/g),
    ].map(([, text]) => text);
  };

  it('leave the end to an attending CEO', () => {
    expect(
      actions({ state: 'waiting', problem: 'your_turn', spoken: 6 }),
    ).toEqual(['Close', 'Delete…', 'Cancel meeting', 'Write the minutes']);
  });

  it('let the meeting go on without an answer that failed', () => {
    expect(
      actions({
        state: 'waiting',
        problem: 'failed',
        asked: [{ number: 1, agentId: 'agent-02' }],
      }),
    ).toEqual([
      'Close',
      'Delete…',
      'Cancel meeting',
      'Go on without the answer',
      'End with minutes',
      'Go on',
    ]);
  });
});

describe('the notice in the 3D view', () => {
  const show = (locale: Locale = 'en-GB', seated = false) =>
    render(createElement(MeetingNotice, { seated, onSeat: none }), locale);

  it('appears only while somebody is in the room', async () => {
    await load(meeting());
    expect(show()).not.toContain('<button');
    liveStore.setStates({ revision: 1, agents: [status('speaking')] });
    for (const locale of LOCALES) {
      const { t } = I18N[locale];
      const markup = show(locale);
      expect(markup).toContain('Lisbon &lt;b&gt;');
      for (const text of [t.meetings.open, t.meetings.sit, t.meetings.say]) {
        expect(markup).toContain(text);
      }
    }
  });

  it('lets the CEO always get up, and an observer say nothing', async () => {
    expect(show('en-GB', true)).toContain('Stand up');
    await load(meeting({ ceoMode: 'observe' }));
    liveStore.setStates({ revision: 1, agents: [status('speaking')] });
    expect(show()).toContain('Take a seat');
    expect(show()).not.toContain('Say something');
  });
});
