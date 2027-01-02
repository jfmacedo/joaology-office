import {
  STOP_PARTS,
  AUDIT_EVENT_TYPES,
  AUDIT_OUTCOMES,
  AUDIT_REASONS,
  SECURITY_PROBLEMS,
  type ApprovalRecord,
  type SecurityAlert,
  type SecurityEvent,
  type SecurityOverview,
} from '@office/shared';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { liveStore } from '../live/liveStore.ts';
import { SecurityPage } from '../pages/SecurityPage.tsx';
import { loadLog, loadSecurity, reviewAlerts } from '../services/security.ts';
import { AlertsPart } from './AlertsPart.tsx';
import { ApprovalsPart, HistoryTable } from './ApprovalsPart.tsx';
import { NO_FILTER, queryOf } from './logFilter.ts';
import { LogPart } from './LogPart.tsx';
import { OverviewPart } from './OverviewPart.tsx';
import { factsOf, Pager } from './SecurityParts.tsx';
import { createSecurityStore, securityStore } from './securityStore.ts';

const EVENT: SecurityEvent = {
  sequence: 7,
  at: 1_000_000,
  type: 'tool-refused',
  category: 'work',
  outcome: 'refused',
  details: {
    agentId: 'agent-02',
    reason: 'out_of_scope',
    tool: 'file.read',
    scope: 'security-logs',
    count: 3,
    taskId: 'gone',
  },
};
const ALERT: SecurityAlert = { ...EVENT, severity: 'warning', reviewed: false };
const GOOD: SecurityOverview = {
  at: 1_000_000,
  audit: {
    damage: { changed: 0, missing: 0, foreign: 0, marker: false },
    saving: true,
    entries: 12,
    since: 0,
  },
  permissions: { damaged: [], employees: 7 },
  paused: false,
  pending: 0,
  execution: false,
  backups: { hasRecoveryKey: true, lastSuccessAt: 1, failing: false },
  recovery: { keyCheckedAt: 1, restoreTestedAt: 1 },
  problems: [],
  events: [EVENT],
  alerts: { unreviewed: 0, shown: [] },
};
const RECORD: ApprovalRecord = {
  id: 'one',
  agentId: 'agent-01',
  taskId: null,
  tool: 'file.read',
  scope: 'security-logs',
  state: 'consumed',
  reason: null,
  outcome: 'succeeded',
  requestedAt: 1,
  decidedAt: 2,
  endedAt: 3,
  test: false,
};

const render = (node: ReactNode, locale: Locale = 'en-GB') =>
  renderToStaticMarkup(
    createElement(I18nContext, { value: I18N[locale] }, node),
  );
const overview = (change: Partial<SecurityOverview>, locale?: Locale) =>
  render(
    createElement(OverviewPart, { overview: { ...GOOD, ...change } }),
    locale,
  );
const reply = (body: unknown, status = 200) => {
  const mock = vi
    .fn<typeof fetch>()
    .mockImplementation(() =>
      Promise.resolve(
        new Response(status === 204 ? null : JSON.stringify(body), { status }),
      ),
    );
  vi.stubGlobal('fetch', mock);
  return mock;
};

afterEach(() => {
  vi.unstubAllGlobals();
  liveStore.reset();
  securityStore.reset();
});

describe('the overview', () => {
  it('says in words what is in order, without a score', () => {
    const markup = overview({});
    for (const text of [
      'Complete',
      '12 entries since',
      'Unchanged from outside',
      'Running',
      'Switched off',
      'Set up',
      'Action of an employee refused',
      'Will',
      'Outside the permitted area',
    ]) {
      expect(markup).toContain(text);
    }
    expect(markup).not.toMatch(/Needs attention|score|%/i);
  });

  it('shows how far the emergency stop has come, in both languages', () => {
    for (const locale of ['en-GB', 'pt-BR'] as const) {
      const { stop } = I18N[locale].t.supervision;
      liveStore.set({ control: { paused: false } });
      const running = overview({}, locale);
      expect(running).toContain(stop.everywhere);
      expect(running).toContain('npm run pause-office');
      expect(running).not.toContain(stop.report);
      const pause = { paused: true, id: 'x', since: 0 } as const;
      liveStore.set({ control: pause });
      expect(overview({}, locale)).toContain(stop.waiting);
      liveStore.set({
        control: {
          ...pause,
          report: STOP_PARTS.map((part, index) => ({
            part,
            stopped: 31 + index,
            pending: part === 'ai' ? 57 : 0,
            unconfirmed: part === 'tasks',
          })),
        },
      });
      const markup = overview({}, locale);
      expect(markup).toContain(stop.everywhereNow);
      for (const part of STOP_PARTS) expect(markup).toContain(stop.parts[part]);
      for (const text of Object.values(stop.results)) {
        expect(markup).toContain(text);
      }
      expect(markup).toContain('>31<');
      expect(markup).toContain('>57<');
      expect(markup).toContain(stop.unconfirmed.tasks.slice(0, 40));
      expect(markup).not.toContain(stop.unconfirmed.meetings.slice(-60));
      // Saving has no number.
      expect(markup).not.toContain('>37<');
    }
  });

  it('says when recovering was tried, and what to do', () => {
    for (const locale of ['en-GB', 'pt-BR'] as const) {
      const { guide, status } = I18N[locale].t.security;
      const tried = overview({}, locale);
      expect(tried).not.toContain(status.keyUnchecked);
      expect(tried).not.toContain(status.restoreTestNone);
      const never = overview(
        { recovery: { keyCheckedAt: null, restoreTestedAt: null } },
        locale,
      );
      expect(never).toContain(status.keyUnchecked);
      expect(never).toContain(status.restoreTestNone);
      expect(guide.cases).toHaveLength(6);
      const text = guide.cases.flatMap(({ steps }) => steps).join();
      for (const command of [
        'reset-password',
        'restore-backup',
        'restore-copy',
        'recovery-key',
        'check-recovery-key',
      ]) {
        expect(text).toContain(`npm run ${command}`);
      }
      for (const { title } of guide.cases) expect(never).toContain(title);
    }
  });

  it('never shows something unknown as good', () => {
    const markup = overview({
      audit: null,
      permissions: null,
      backups: null,
      recovery: null,
      events: null,
      alerts: null,
    });
    expect(markup.match(/Could not be checked/g)).toHaveLength(5);
    expect(markup).toContain('can’t be read');
    expect(markup).not.toMatch(/Complete<|Last checked|Unchanged|Set up/);
  });

  it('shows damage, a missing key and what needs attention', () => {
    const markup = overview(
      {
        audit: {
          ...GOOD.audit!,
          damage: { changed: 2, missing: 1, foreign: 0, marker: false },
        },
        backups: { hasRecoveryKey: false, lastSuccessAt: null, failing: true },
        problems: [{ type: 'audit-damaged', severity: 'critical' }],
        alerts: { unreviewed: 2, shown: [ALERT] },
      },
      'pt-BR',
    );
    for (const text of [
      'Danificado',
      'Alteradas: 2',
      'Faltando',
      'Nenhum ainda',
      'Precisa de atenção: 3',
    ]) {
      expect(markup).toContain(text);
    }
  });
});

describe('the lists', () => {
  it('have all words in both languages', () => {
    for (const locale of ['en-GB', 'pt-BR'] as const) {
      const { kinds, reasons, outcomes, problems } = I18N[locale].t.security;
      for (const type of AUDIT_EVENT_TYPES) expect(kinds[type]).toBeTruthy();
      for (const one of AUDIT_REASONS) expect(reasons[one]).toBeTruthy();
      for (const one of AUDIT_OUTCOMES) expect(outcomes[one]).toBeTruthy();
      for (const one of SECURITY_PROBLEMS) expect(problems[one]).toBeTruthy();
    }
  });

  it('tell the details in words', () => {
    expect(factsOf(I18N['en-GB'], EVENT)).toEqual([
      'Outside the permitted area',
      'Read files · Security logs',
      '3 more times',
    ]);
    const of = (details: SecurityEvent['details']) =>
      factsOf(I18N['pt-BR'], { ...EVENT, details });
    expect(of({ added: 1, removed: 2 })).toEqual([
      'Adicionadas: 1 · Retiradas: 2',
    ]);
    // From a later version of the backend, as plain text.
    expect(of({ reason: '<b>new</b>' })).toEqual(['<b>new</b>']);
  });

  it('show how a request ended', () => {
    const markup = render(
      createElement(HistoryTable, {
        records: [
          RECORD,
          { ...RECORD, id: 'two', outcome: null },
          {
            ...RECORD,
            id: 'three',
            state: 'withdrawn',
            reason: 'paused',
            outcome: null,
            test: true,
          },
          {
            ...RECORD,
            id: 'four',
            state: 'approved',
            outcome: null,
            endedAt: null,
          },
        ],
      }),
    );
    for (const text of [
      'Succeeded',
      'Not finished',
      'Withdrawn',
      'Emergency pause',
      'Test',
      'Approved, not used yet',
      'Sophie',
    ]) {
      expect(markup).toContain(text);
    }
  });

  it('can be used with the keyboard', () => {
    const markup = overview({});
    expect(markup).toMatch(/role="region"[^>]*tabindex="0"/i);
    const pager = (isFirst: boolean, hasOlder: boolean) =>
      render(
        createElement(Pager, {
          isFirst,
          hasOlder,
          newer: () => {},
          older: () => {},
        }),
      );
    expect(pager(true, false)).toBe('');
    // Stays focusable at the end.
    expect(pager(true, true)).toContain('aria-disabled="true"');
    expect(pager(true, true)).not.toContain(' disabled');
  });

  it('say that they are loading', () => {
    expect(render(createElement(LogPart, { revision: 0 }))).toContain(
      'Loading…',
    );
    const loading = render(createElement(ApprovalsPart, { revision: 0 }));
    expect(loading.match(/Loading…/g)).toHaveLength(2);
    liveStore.set({ approvals: [] });
    expect(render(createElement(ApprovalsPart, { revision: 0 }))).toContain(
      'Nothing waits for your approval.',
    );
  });
});

describe('alerts', () => {
  const page = (change: Partial<SecurityOverview>, locale?: Locale) =>
    render(
      createElement(AlertsPart, { overview: { ...GOOD, ...change } }),
      locale,
    );

  it('show severity and review status, and what stays until it is solved', () => {
    const markup = page({
      problems: [
        { type: 'recovery-key-missing', severity: 'warning' },
        {
          type: 'permissions-damaged',
          severity: 'critical',
          agentId: 'agent-02',
        },
      ],
      alerts: {
        unreviewed: 5,
        shown: [ALERT, { ...ALERT, sequence: 6, reviewed: true }],
      },
    });
    for (const text of [
      'npm run recovery-key',
      'Critical',
      'Will: ',
      'Not reviewed',
      'The latest 1 of 5 are shown.',
    ]) {
      expect(markup).toContain(text);
    }
    expect(markup.match(/Mark as reviewed: /g)).toHaveLength(1);
  });

  it('say when there is nothing, and when nobody knows', () => {
    expect(page({})).toContain('No alerts to review.');
    expect(page({}, 'pt-BR')).toContain('Nada precisa de ação.');
    expect(page({ alerts: null })).not.toContain('No alerts to review.');
  });
});

describe('the days of the filter', () => {
  it('are whole, in the time zone of the computer', () => {
    const query = queryOf({
      ...NO_FILTER,
      from: '2030-03-31',
      to: '2030-03-31',
    });
    expect(query).toEqual({
      from: new Date(2030, 2, 31).getTime(),
      to: new Date(2030, 3, 1).getTime(),
    });
  });

  it('must be in order, and may be missing', () => {
    const of = (from: string, to: string) =>
      queryOf({ ...NO_FILTER, from, to });
    expect(of('2030-02-01', '2030-01-31')).toBeUndefined();
    expect(of('', '')).toEqual({});
    expect(of('0002-01-01', '')).toEqual({});
  });
});

describe('the backend', () => {
  it('is asked with the filters, and only a right answer counts', async () => {
    const mock = reply({ entries: [EVENT], next: null });
    expect(await loadLog({ category: 'work', from: 5 }, 9)).toMatchObject({
      next: null,
    });
    expect(mock.mock.calls[0]?.[0]).toBe(
      '/api/security/log?category=work&from=5&before=9',
    );
    for (const wrong of [
      {},
      { entries: [{ ...EVENT, type: 'other' }], next: null },
      { entries: [{ ...EVENT, details: { password: 'x' } }], next: null },
      { entries: [{ ...EVENT, at: 1e300 }], next: null },
    ]) {
      reply(wrong);
      expect(await loadLog({})).toBe('unreachable');
    }
    reply({ error: 'not_authenticated' }, 401);
    expect(await loadSecurity()).toBe('signed_out');
  });

  it('gets a review with the CSRF token', async () => {
    const mock = reply(undefined, 204);
    expect(await reviewAlerts({ first: 1, last: 2 }, 'token')).toBeUndefined();
    const [url, init] = mock.mock.calls[0]!;
    expect([url, init?.body]).toEqual([
      '/api/security/alerts/review',
      '{"first":1,"last":2}',
    ]);
    expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
    reply({ error: 'outdated' }, 409);
    expect(await reviewAlerts({ first: 1, last: 2 }, 'token')).toBe('outdated');
    reply({ error: 'internal_error' }, 500);
    expect(await reviewAlerts({ first: 1, last: 2 }, 'token')).toBe(
      'not_saved',
    );
  });
});

describe('the store', () => {
  it('asks only while somebody looks, and keeps the last answer', async () => {
    const store = createSecurityStore();
    const mock = reply(GOOD);
    store.refresh();
    expect(mock).not.toHaveBeenCalled();
    store.subscribe(() => {});
    store.refresh();
    store.refresh();
    await vi.waitFor(() => {
      expect(store.getState().current).toBe(true);
    }, 10_000);
    expect(mock.mock.calls.length).toBeLessThanOrEqual(2);
    reply({}, 500);
    await store.load();
    expect(store.getState()).toMatchObject({
      current: false,
      failure: 'unreachable',
      overview: { at: GOOD.at },
    });
  });

  it('forgets everything at the sign-out, also a late answer', async () => {
    const store = createSecurityStore();
    reply(GOOD);
    const loading = store.load();
    store.reset();
    await loading;
    expect(store.getState().overview).toBeUndefined();
  });

  it('shows an old answer as such', async () => {
    const page = () => render(createElement(SecurityPage));
    expect(page()).toContain('Loading…');
    reply(GOOD);
    await securityStore.load();
    expect(page()).not.toContain('This may be out of date.');
    securityStore.disconnect();
    expect(page()).toContain('This may be out of date.');
    securityStore.reset();
    reply({}, 500);
    await securityStore.load();
    expect(page()).not.toContain('Loading…');
    expect(page()).toContain('The backend did not answer');
  });
});
