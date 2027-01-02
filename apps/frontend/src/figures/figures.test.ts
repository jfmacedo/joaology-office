import {
  FIGURE_KEYS,
  INITIAL_TEAM,
  isFigures,
  type EmployeeFigures,
  type Figures,
} from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Indicators } from '../app/Indicators.tsx';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import { deskOf } from '../office/desk.ts';
import { DashboardPage } from '../pages/DashboardPage.tsx';
import { createFigureStore, figureStore } from './figureStore.ts';
import { nextMidnight, startOf } from './periods.ts';

const own = (agentId: string, value: number) =>
  ({
    agentId,
    ...Object.fromEntries(FIGURE_KEYS.map((key) => [key, value])),
  }) as EmployeeFigures;
const answer = (since: number, value = 1): Figures => ({
  since,
  employees: INITIAL_TEAM.employees.map(({ id }) => own(id, value)),
});
const sinceOf = (url: string) =>
  Number(new URL(url, 'http://office').searchParams.get('since'));

/** A backend that answers each question with this value. */
function backend(value: () => number | undefined) {
  const fetched = vi.fn((url: string) => {
    const now = value();
    return Promise.resolve(
      now === undefined
        ? new Response('{}', { status: 502 })
        : new Response(JSON.stringify(answer(sinceOf(url), now))),
    );
  });
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  figureStore.reset();
});

describe('periods', () => {
  const now = new Date(2026, 2, 3, 15, 30).getTime();

  it('begin at midnight, and count today', () => {
    expect(startOf('today', now)).toBe(new Date(2026, 2, 3).getTime());
    expect(startOf('week', now)).toBe(new Date(2026, 1, 25).getTime());
    expect(startOf('month', now)).toBe(new Date(2026, 1, 2).getTime());
    expect(startOf('all', now)).toBe(0);
    expect(nextMidnight(now)).toBe(new Date(2026, 2, 4).getTime());
  });
});

describe('figure store', () => {
  it('knows nothing until the backend has answered', async () => {
    const store = createFigureStore();
    backend(() => undefined);
    await store.load();
    expect(store.getState()).toMatchObject({ current: false, figures: {} });
    backend(() => 2);
    await store.load();
    expect(store.getState().current).toBe(true);
    expect(store.getState().figures.all?.since).toBe(0);
    store.reset();
  });

  it('asks once more if something changes meanwhile', async () => {
    const store = createFigureStore();
    let value = 1;
    const fetched = backend(() => value);
    const first = store.load();
    void store.load();
    void store.load();
    value = 5;
    await first;
    // Today and everything, twice.
    expect(fetched).toHaveBeenCalledTimes(4);
    expect(store.getState().figures.today?.employees[0]?.completed).toBe(5);
    store.reset();
  });

  it('ignores an answer after the connection was lost', async () => {
    const store = createFigureStore();
    backend(() => 1);
    const loading = store.load();
    store.disconnect();
    await loading;
    expect(store.getState()).toMatchObject({ current: false, figures: {} });
  });

  it('counts anew when the day ends', async () => {
    vi.useFakeTimers({ now: new Date(2026, 2, 3, 23, 59, 50) });
    const store = createFigureStore();
    const fetched = backend(() => 1);
    await store.load();
    await vi.advanceTimersByTimeAsync(12_000);
    expect(fetched).toHaveBeenCalledTimes(4);
    expect(store.getState().figures.today?.since).toBe(
      new Date(2026, 2, 4).getTime(),
    );
    store.reset();
  });

  it('refuses invalid figures', () => {
    const valid = answer(0);
    expect(isFigures(valid)).toBe(true);
    for (const wrong of [
      null,
      {},
      { since: 0 },
      { ...valid, since: '0' },
      { ...valid, employees: [{ agentId: 'agent-01' }] },
      { ...valid, employees: [{ ...own('agent-01', 1), failed: -1 }] },
      { ...valid, employees: [{ ...own('agent-01', 1), workingMs: null }] },
    ]) {
      expect(isFigures(wrong)).toBe(false);
    }
  });
});

describe('dashboard', () => {
  const render = (locale: 'en-GB' | 'pt-BR' = 'en-GB') =>
    renderToStaticMarkup(
      createElement(
        I18nContext,
        { value: I18N[locale] },
        createElement(DashboardPage),
      ),
    );

  it('shows a dash and never a zero for what is unknown', () => {
    const markup = render();
    const values = [...markup.matchAll(/<dd>(.*?)<\/dd>/g)].map(
      ([, value = '']) => value.replaceAll(/<[^>]+>/g, ''),
    );
    expect(new Set(values)).toEqual(new Set(['—Not available yet']));
    expect(markup).not.toContain('<table');
  });

  it('adds up exactly what the backend has counted', async () => {
    backend(() => 2);
    await figureStore.load();
    const markup = render();
    expect(markup).toMatch(/Completed tasks<\/dt><dd>14</);
    expect(markup.match(/<th scope="row">/g)).toHaveLength(7);
    expect(markup).toContain('Invented test answers included here: 14.');
    expect(render('pt-BR')).toContain('Tarefas concluídas');
    // Nothing about money, and nobody is rated.
    expect(markup).not.toMatch(/cost|budget|limit|price|score|rating|[$€£%]/i);
  });

  it('agrees with the indicators', async () => {
    backend(() => 2);
    await figureStore.load();
    const markup = renderToStaticMarkup(createElement(Indicators));
    expect(markup).toMatch(/Completed<\/dt><dd>14</);
    expect(markup).toMatch(/AI usage<\/dt><dd>28</);
    expect(markup).toContain(
      'Requests to the AI today: 28. Characters written: 14',
    );
    figureStore.disconnect();
    expect(renderToStaticMarkup(createElement(Indicators))).not.toMatch(
      /AI usage<\/dt><dd>28</,
    );
  });
});

describe('locating', () => {
  it('knows the room of everyone without the 3D view', () => {
    for (const { id, displayName } of INITIAL_TEAM.employees) {
      expect(deskOf(id, 'en-GB')).toMatchObject({ name: displayName });
      expect(deskOf(id, 'pt-BR')?.room).toBeTruthy();
    }
    expect(deskOf('ceo', 'en-GB')).toBeUndefined();
    expect(deskOf('unknown', 'en-GB')).toBeUndefined();
  });
});
