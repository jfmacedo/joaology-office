import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { search } from '../services/search.ts';
import { Search } from './Search.tsx';
import { canSearch } from './useSearch.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

const find = (signal = new AbortController().signal) =>
  search('salary', 'all', 'token', signal);

describe('the search', () => {
  it('sends the words in the body, and never in the address', async () => {
    const hit = { kind: 'file', id: '1', title: 'Salary.txt' };
    const fetched = vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json({ hits: [hit], more: false })),
    );
    vi.stubGlobal('fetch', fetched);
    expect(await find()).toEqual({ hits: [hit], more: false });
    const [url, init] = fetched.mock.calls[0]!;
    expect(url).toBe('/api/search');
    expect(init?.body).toBe('{"text":"salary","scope":"all"}');
    expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
  });

  it('accepts no unexpected answer', async () => {
    for (const [body, status, expected] of [
      [{ hits: [{ kind: 'secret' }], more: false }, 200, 'unreachable'],
      [{}, 500, 'unreachable'],
      [{}, 401, 'signed_out'],
    ] as const) {
      vi.stubGlobal('fetch', () =>
        Promise.resolve(Response.json(body, { status })),
      );
      expect(await find()).toBe(expected);
    }
    vi.stubGlobal('fetch', () => Promise.reject(new Error('stopped')));
    expect(await find(AbortSignal.abort())).toBe('aborted');
  });

  it('waits for two letters', () => {
    expect([' a ', '', 'ab'].map(canSearch)).toEqual([false, false, true]);
  });

  it.each<[Locale, string]>([
    ['en-GB', 'Search people, tasks, conversations and files'],
    ['pt-BR', 'Pesquisar pessoas, tarefas, conversas e arquivos'],
  ])('is a closed field with a name in %s', (locale, hint) => {
    const markup = renderToStaticMarkup(
      createElement(
        I18nContext,
        { value: I18N[locale] },
        createElement(Search, { onSelectPerson: () => {} }),
      ),
    );
    expect(markup).toContain(hint);
    expect(markup).toContain('role="combobox"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain('disabled');
  });
});
