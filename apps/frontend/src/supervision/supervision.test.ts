import { type ApprovalRequest } from '@office/shared';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Indicators } from '../app/Indicators.tsx';
import { NoticeList } from '../events/NotificationCenter.tsx';
import { createEventStore } from '../events/eventStore.ts';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { liveStore } from '../live/liveStore.ts';
import { sendMessage } from '../services/chat.ts';
import {
  decideApproval,
  pauseEverywhere,
  pauseOffice,
  resumeOffice,
} from '../services/supervision.ts';
import { PauseControl } from './PauseControl.tsx';

const REQUEST: ApprovalRequest = {
  id: 'one',
  agentId: 'agent-01',
  tool: 'email.send',
  scope: 'external-email',
  parameters: { to: 'someone@example.com', body: '<b>Hi</b>', extra: 'x' },
  digest: 'abc',
  at: 0,
  expiresAt: 3_600_000,
  test: false,
};

const render = (element: ReactNode, locale: Locale = 'en-GB') =>
  renderToStaticMarkup(
    createElement(I18nContext, { value: I18N[locale] }, element),
  );

afterEach(() => {
  liveStore.reset();
  vi.unstubAllGlobals();
});

describe('requests to the backend', () => {
  it('name exactly what was shown, with the CSRF token', async () => {
    const mock = vi
      .fn<typeof fetch>()
      .mockImplementation(() =>
        Promise.resolve(new Response(null, { status: 204 })),
      );
    vi.stubGlobal('fetch', mock);
    await pauseOffice('token');
    await pauseEverywhere('token');
    await resumeOffice('pause-1', 'token');
    await decideApproval(REQUEST, 'approve', 'token');
    expect(mock.mock.calls.map(([url, init]) => [url, init?.body])).toEqual([
      ['/api/control/pause', '{}'],
      ['/api/control/pause-everywhere', '{}'],
      ['/api/control/resume', '{"id":"pause-1"}'],
      ['/api/approvals/one/decision', '{"decision":"approve","digest":"abc"}'],
    ]);
    for (const [, init] of mock.mock.calls) {
      expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
    }
  });

  it('never report success without the backend', async () => {
    const mock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', mock);
    for (const [status, failure] of [
      [403, 'signed_out'],
      [409, 'outdated'],
      [423, 'paused'],
      [500, 'unreachable'],
      [503, 'unconfirmed'],
    ] as const) {
      mock.mockResolvedValueOnce(new Response('', { status }));
      expect(await pauseOffice('token')).toBe(failure);
    }
    mock.mockRejectedValueOnce(new Error('offline'));
    expect(await pauseOffice('token')).toBe('unreachable');
    mock.mockResolvedValueOnce(
      Response.json({ error: 'office_paused' }, { status: 423 }),
    );
    expect(
      await sendMessage(
        'one',
        { text: 'Hi', language: 'en-GB', after: 0 },
        'token',
      ),
    ).toBe('paused');
  });
});

describe('controls', () => {
  it('offer the pause also while the state is unknown', () => {
    expect(render(createElement(PauseControl))).toContain('Emergency pause');
    liveStore.set({ control: { paused: true, id: 'x', since: 0 } });
    expect(render(createElement(PauseControl))).toContain('Resume…');
    expect(render(createElement(PauseControl), 'pt-BR')).toContain('Retomar…');
  });

  it('say if not everything has certainly stopped', () => {
    const report = (unconfirmed: boolean) => {
      liveStore.set({
        control: {
          paused: true,
          id: 'x',
          since: 0,
          report: [{ part: 'tasks', stopped: 1, pending: 0, unconfirmed }],
        },
      });
      return render(createElement(PauseControl));
    };
    const { unconfirmed } = I18N['en-GB'].t.supervision;
    expect(report(false)).not.toContain(unconfirmed);
    expect(report(true)).toContain(unconfirmed);
  });

  it('show only a state that the backend has reported', () => {
    expect(render(createElement(Indicators))).not.toMatch(/Running|Paused/);
    liveStore.set({ control: { paused: false }, approvals: [REQUEST] });
    expect(render(createElement(Indicators))).toContain('Running');
    liveStore.set({ control: { paused: true, id: 'x', since: 0 } });
    expect(render(createElement(Indicators))).toContain('Paused');
  });

  it('show every detail of a request as plain text', () => {
    liveStore.set({ approvals: [REQUEST] });
    const list = createElement(NoticeList, { notices: [], unread: 0 });
    const markup = render(list);
    for (const text of [
      'Sophie: Send an email',
      'someone@example.com',
      '&lt;b&gt;Hi&lt;/b&gt;',
      'extra',
      'Approve…',
      'Deny',
    ]) {
      expect(markup).toContain(text);
    }
    expect(markup).not.toContain('demo-tag');
    expect(render(list, 'pt-BR')).toContain('Enviar um e-mail');
    liveStore.set({ approvals: [{ ...REQUEST, test: true }] });
    expect(render(list)).toContain('demo-tag');
  });

  it('name the area of a protected file in words', () => {
    const request = {
      ...REQUEST,
      taskId: 'unknown',
      tool: 'file.read',
      parameters: { area: 'security-logs', path: 'night.txt' },
    };
    liveStore.set({ approvals: [request] });
    const list = createElement(NoticeList, { notices: [], unread: 0 });
    for (const locale of ['en-GB', 'pt-BR'] as const) {
      const markup = render(list, locale);
      expect(markup).toContain('night.txt');
      expect(markup).toContain(I18N[locale].t.files.areas['security-logs']);
      expect(markup).not.toContain('security-logs');
    }
  });
});

describe('activity', () => {
  it('sorts supervision into system and approvals', () => {
    const store = createEventStore();
    store.addActivity([
      { id: 'a', at: 1, event: 'office-paused' },
      {
        id: 'b',
        at: 2,
        event: 'approval-denied',
        agentId: 'agent-01',
        test: true,
      },
    ]);
    expect(store.getState().activity).toMatchObject([
      { kind: 'approval', event: 'approval-denied', test: true },
      { kind: 'system', event: 'office-paused', level: 'warning' },
    ]);
  });
});
