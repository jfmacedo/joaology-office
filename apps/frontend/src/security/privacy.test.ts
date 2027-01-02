import { DATA_KINDS, type PrivacyOverview } from '@office/shared';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { exportData, loadPrivacy } from '../services/privacy.ts';
import { ExportForm, PrivacyPart, StoredDataList } from './PrivacyPart.tsx';
import { factsOf } from './SecurityParts.tsx';

const OVERVIEW: PrivacyOverview = {
  data: DATA_KINDS.map((kind, index) => ({
    kind,
    count: index * 1_000,
    since: index ? 1_000_000 : null,
  })),
};
const render = (children: ReactNode, locale: Locale = 'en-GB') =>
  renderToStaticMarkup(
    createElement(I18nContext, { value: I18N[locale] }, children),
  );
const reply = (body: BodyInit, init: ResponseInit = {}) => {
  const mock = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(body, init)),
  );
  vi.stubGlobal('fetch', mock);
  return mock;
};
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Privacy part', () => {
  it.each(['en-GB', 'pt-BR'] as const)('shows every kind in %s', (locale) => {
    const words = I18N[locale].t.security.privacy;
    const markup = render(createElement(StoredDataList, OVERVIEW), locale);
    for (const kind of DATA_KINDS) {
      expect(markup).toContain(words.kinds[kind].name);
      expect(markup).toContain(`${words.open}: ${words.kinds[kind].name}`);
    }
    expect(markup).toContain(locale === 'pt-BR' ? '9.000' : '9,000');
  });

  it.each(['en-GB', 'pt-BR'] as const)(
    'warns before an export, and tells the kinds of deletion apart in %s',
    (locale) => {
      const words = I18N[locale].t.security.privacy;
      const markup = render(
        createElement(PrivacyPart, { revision: 0 }),
        locale,
      );
      expect(markup).toContain(words.warningTitle);
      expect(words.deletion.places).toHaveLength(4);
      for (const [place] of words.deletion.places) {
        expect(markup).toContain(place);
      }
    },
  );

  it('exports nothing without a choice and the password', () => {
    const markup = render(createElement(ExportForm));
    expect(markup).toMatch(/type="submit"[^>]*disabled/);
    expect(markup).not.toContain('checked');
  });

  it('names an export in the audit log', () => {
    const facts = (data: string) =>
      factsOf(I18N['en-GB'], {
        sequence: 1,
        at: 1,
        type: 'data-exported',
        category: 'access',
        outcome: 'done',
        details: { data, count: 12 },
      })[0];
    expect(facts('memories')).toBe('Memories');
    // From a later version of the backend.
    expect(facts('other')).toBe('other');
  });
});

describe('the backend', () => {
  it('is believed only if every kind is there', async () => {
    reply(JSON.stringify(OVERVIEW));
    expect(await loadPrivacy()).toEqual(OVERVIEW);
    for (const data of [
      OVERVIEW.data.slice(1),
      OVERVIEW.data.map((one) => ({ ...one, count: -1 })),
      OVERVIEW.data.map((one) => ({ ...one, since: 1e300 })),
    ]) {
      reply(JSON.stringify({ data }));
      expect(await loadPrivacy()).toBe('unreachable');
    }
  });

  it('gets the password once, with the CSRF token', async () => {
    const mock = reply('{}', { headers: { 'x-damaged-entries': '2' } });
    const request = { kinds: ['tasks'], password: 'synthetic' } as const;
    expect(await exportData(request, 'token')).toMatchObject({ damaged: 2 });
    const [url, init] = mock.mock.calls[0]!;
    expect([url, init?.body]).toEqual([
      '/api/privacy/export',
      JSON.stringify(request),
    ]);
    expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
  });

  it.each([
    [401, 'invalid_password', 'invalid_password'],
    [429, 'too_many_attempts', 'too_many_attempts'],
    [401, 'not_authenticated', 'signed_out'],
    [403, 'csrf_failed', 'signed_out'],
    [500, 'internal_error', 'not_saved'],
    [400, 'invalid_request', 'unreachable'],
  ])('with %i %s is %s', async (status, error, failure) => {
    reply(JSON.stringify({ error }), { status });
    expect(await exportData({ kinds: ['tasks'], password: 'x' }, '')).toBe(
      failure,
    );
  });
});
