import type { CopiesPreview, RetentionPreview } from '@office/shared';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import {
  deleteCopies,
  loadRetention,
  previewCopies,
  previewRetention,
  turnOffRetention,
  turnOnRetention,
} from '../services/deletion.ts';
import {
  CopiesFacts,
  RetentionFacts,
  RetentionForm,
} from './RetentionPart.tsx';
import { factsOf } from './SecurityParts.tsx';

const RULES = {
  conversations: 90,
  work: null,
  activity: 30,
  backups: null,
} as const;
const PREVIEW: RetentionPreview = {
  digest: 'f'.repeat(64),
  conversations: [{ id: 'one', name: '<b>Talk</b>' }],
  tasks: [{ id: 'two', name: null }],
  meetings: [],
  activity: 1_200,
  backups: [{ id: 'three', createdAt: 1, kind: 'manual' }],
  kept: 4,
};
const COPY = { name: 'office-version-3.db', at: 1, size: 10 };
const COPIES: CopiesPreview = {
  digest: 'f'.repeat(64),
  old: [COPY],
  kept: [{ ...COPY, name: 'office-version-4.db' }],
  unreadable: 1,
};
const reply = (body: unknown, status = 200) => {
  const fetched = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(status === 204 ? null : JSON.stringify(body), { status }),
    ),
  );
  vi.stubGlobal('fetch', fetched);
  return fetched;
};
afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each(['en-GB', 'pt-BR'] as const)('old data in %s', (locale) => {
  const { t, format } = I18N[locale];
  const { retention, copies } = t.security.privacy;
  const show = (element: ReactElement) =>
    renderToStaticMarkup(
      createElement(I18nContext, { value: I18N[locale] }, element),
    );

  it('is listed before anything goes', () => {
    const markup = show(createElement(RetentionFacts, { preview: PREVIEW }));
    for (const text of [
      '&lt;b&gt;Talk',
      t.deletion.unreadable,
      t.backups.kinds.manual,
      retention.activity(format.number(1_200)),
      retention.kept('4'),
      retention.remain,
    ]) {
      expect(markup).toContain(text);
    }
    expect(markup).not.toContain(retention.nothing);
    const empty = {
      ...PREVIEW,
      conversations: [],
      tasks: [],
      backups: [],
      activity: 0,
    };
    expect(show(createElement(RetentionFacts, { preview: empty }))).toContain(
      retention.nothing,
    );
  });

  it('can’t be chosen before the present rules are known', () => {
    const markup = show(createElement(RetentionForm, { revision: 0 }));
    expect(markup.match(/<select[^>]* disabled/g)).toHaveLength(4);
    expect(markup).not.toContain(retention.on);
    expect(markup).not.toContain(retention.off);
  });

  it('says which copies go and which stay', () => {
    const markup = show(createElement(CopiesFacts, { preview: COPIES }));
    for (const text of [
      `${copies.old} (1)`,
      `${copies.kept} (1)`,
      'office-version-3.db',
      copies.unreadable('1'),
    ]) {
      expect(markup).toContain(text);
    }
  });

  it('is named in the audit log', () => {
    const event = {
      sequence: 1,
      at: 1,
      category: 'access',
      outcome: 'done',
    } as const;
    expect(
      factsOf(I18N[locale], {
        ...event,
        type: 'data-deleted',
        details: { data: 'activity', count: 7, automatic: 1 },
      }),
    ).toEqual([
      t.security.facts.automatic,
      t.security.privacy.kinds.activity.name,
      t.security.facts.entries('7'),
    ]);
  });
});

describe('the requests', () => {
  it('send the rules and what was shown, with the token', async () => {
    reply(PREVIEW);
    expect(await previewRetention(RULES, 'token')).toEqual(PREVIEW);
    const request = { rules: RULES, digest: 'one', password: 'synthetic' };
    const fetched = reply(null, 204);
    expect(await turnOnRetention(request, 'token')).toBeUndefined();
    const [path, init] = fetched.mock.calls[0]!;
    expect(path).toBe('/api/privacy/retention');
    expect(init?.headers).toMatchObject({ 'x-csrf-token': 'token' });
    expect(JSON.parse(init?.body as string)).toEqual(request);
    expect(await turnOffRetention('token')).toBeUndefined();
    expect(fetched.mock.calls[1]?.[1]?.method).toBe('DELETE');
    reply(COPIES);
    expect(await previewCopies('token')).toEqual(COPIES);
  });

  it('believe nothing that makes no sense', async () => {
    reply({ rules: { ...RULES, work: 1 } });
    expect(await loadRetention()).toBe('unreachable');
    reply({ ...PREVIEW, backups: [{ id: 'one' }] });
    expect(await previewRetention(RULES, 'token')).toBe('unreachable');
    reply({ ...COPIES, old: [{}] });
    expect(await previewCopies('token')).toBe('unreachable');
    reply({ rules: null });
    expect(await loadRetention()).toEqual({ rules: null });
  });

  it('explain a backup that is being made', async () => {
    reply({ error: 'backup_busy' }, 409);
    const request = { digest: 'one', password: 'synthetic' };
    expect(await deleteCopies(request, 'token')).toBe('busy');
  });
});
