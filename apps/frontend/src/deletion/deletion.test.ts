import type { DeletionPreview } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import { MemoryOriginText } from '../memories/MemoryParts.tsx';
import { factsOf } from '../security/SecurityParts.tsx';
import { deleteForGood, previewDeletion } from '../services/deletion.ts';
import { DeletionFacts } from './DeletionDialog.tsx';

const PREVIEW: DeletionPreview = {
  digest: 'f'.repeat(64),
  running: false,
  tasks: [
    { id: 'one', name: '<b>Trip</b>' },
    { id: 'two', name: null },
  ],
  meetings: [{ id: 'three', name: 'Talk' }],
  files: [{ id: 'four', name: 'plan.md' }],
  memories: 3,
  approvals: 0,
  versions: [],
};
const TARGET = { type: 'task', id: 'one' } as const;
const REQUEST = {
  target: TARGET,
  digest: PREVIEW.digest,
  deleteFiles: false,
  password: 'synthetic',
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

describe.each(['en-GB', 'pt-BR'] as const)('a preview in %s', (locale) => {
  const { t } = I18N[locale];
  const show = (preview: DeletionPreview) =>
    renderToStaticMarkup(
      createElement(
        I18nContext,
        { value: I18N[locale] },
        createElement(DeletionFacts, { preview }),
      ),
    );

  it('names everything that goes, and where it can still be', () => {
    const markup = show(PREVIEW);
    expect(markup).toContain('&lt;b&gt;Trip');
    for (const text of [
      t.deletion.unreadable,
      'Talk',
      'plan.md',
      t.deletion.memories('3'),
      t.deletion.backups,
      t.deletion.outside,
    ]) {
      expect(markup).toContain(text);
    }
    expect(markup).not.toContain(t.deletion.approvals('0'));
  });

  it('says which versions of a profile go', () => {
    const versions = { ...PREVIEW, tasks: [], meetings: [], files: [] };
    expect(show({ ...versions, versions: [1, 3] })).toContain(
      t.deletion.versions('1, 3'),
    );
  });

  it('says that the task of a memory was deleted', () => {
    const suggested = {
      agentId: 'agent-01',
      source: { type: 'task', taskId: null },
      model: 'mock:1',
      simulated: false,
    } as const;
    const markup = renderToStaticMarkup(
      createElement(
        I18nContext,
        { value: I18N[locale] },
        createElement(MemoryOriginText, { suggested }),
      ),
    );
    expect(markup).toBe(t.memories.suggestedBy('Sophie', 'mock:1', 'deleted'));
  });
});

it('a deletion is named in the audit log with its kind and number', () => {
  const facts = factsOf(I18N['en-GB'], {
    sequence: 1,
    at: 1,
    type: 'data-deleted',
    category: 'access',
    outcome: 'done',
    details: { data: 'tasks', count: 12 },
  });
  expect(facts).toEqual([
    'Tasks and missions',
    I18N['en-GB'].t.security.facts.entries('12'),
  ]);
});

describe('the requests', () => {
  it('send the token, and delete only what was shown', async () => {
    let fetched = reply(PREVIEW);
    expect(await previewDeletion(TARGET, 'token')).toEqual(PREVIEW);
    expect(fetched.mock.calls[0]?.[0]).toBe('/api/privacy/deletion/preview');
    fetched = reply(null, 204);
    expect(await deleteForGood(REQUEST, 'token')).toBeUndefined();
    const [path, init] = fetched.mock.calls[0]!;
    expect(path).toBe('/api/privacy/deletion');
    expect(init?.headers).toMatchObject({ 'x-csrf-token': 'token' });
    expect(JSON.parse(init?.body as string)).toEqual(REQUEST);
  });

  it.each([
    [401, 'invalid_password', 'invalid_password'],
    [401, 'not_authenticated', 'signed_out'],
    [403, 'csrf_failed', 'signed_out'],
    [429, 'too_many_attempts', 'too_many_attempts'],
    [409, 'outdated', 'outdated'],
    [409, 'work_running', 'running'],
    [404, 'not_found', 'gone'],
    [409, 'not_available', 'gone'],
    [500, 'internal_error', 'not_saved'],
  ])('explain %i %s', async (status, error, failure) => {
    reply({ error }, status);
    expect(await deleteForGood(REQUEST, 'token')).toBe(failure);
    expect(await previewDeletion(TARGET, 'token')).toBe(failure);
  });

  it('believe no preview that makes no sense', async () => {
    for (const change of [{ memories: -1 }, { tasks: [{}] }, { digest: '' }]) {
      reply({ ...PREVIEW, ...change });
      expect(await previewDeletion(TARGET, 'token')).toBe('unreachable');
    }
  });
});
