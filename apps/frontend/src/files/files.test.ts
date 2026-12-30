import { FILE_AREAS, FILE_DETAILS_HEADER, type FileList } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enGB } from '../i18n/en-GB.ts';
import { createFormat } from '../i18n/format.ts';
import { FileTable } from '../pages/FilesPage.tsx';
import { addFile, deleteFile, loadContent } from '../services/files.ts';
import { decodeText } from './content.ts';
import { createFileStore } from './fileStore.ts';

const file = {
  id: 'one',
  path: 'Folder/<b>Plan</b>.txt',
  type: 'text',
  size: 1536,
  area: 'own-workspace',
  agentId: 'agent-02',
  taskIds: [],
  version: 1,
  createdAt: 1,
  updatedAt: 1,
} as const;
const safe = { ...file, path: 'Folder/Plan.txt' };
const listOf = (...files: object[]) => ({
  files,
  access: Object.fromEntries(FILE_AREAS.map((area) => [area, []])),
});
const reply = (body: unknown, status = 200) => {
  const fetched = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetched);
  return fetched;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('file store', () => {
  it('uses only the answer to the latest question', async () => {
    const store = createFileStore();
    const answers: ((response: Response) => void)[] = [];
    vi.stubGlobal(
      'fetch',
      () => new Promise((resolve) => answers.push(resolve)),
    );
    const first = store.load();
    const second = store.load();
    answers[1]?.(new Response(JSON.stringify(listOf(safe))));
    await second;
    answers[0]?.(new Response(JSON.stringify(listOf())));
    await first;
    expect(store.getState().list?.files).toHaveLength(1);
  });

  it('says when it may be out of date, and forgets all at sign-out', async () => {
    const store = createFileStore();
    reply(listOf(safe));
    await store.load();
    expect(store.getState().current).toBe(true);
    reply({ error: 'internal_error' }, 500);
    await store.load();
    expect(store.getState()).toMatchObject({ current: false });
    expect(store.getState().list?.files).toHaveLength(1);
    store.show({ agentId: 'agent-02' });
    store.reset();
    expect(store.getState().list).toBeUndefined();
    expect(store.getState().view.agentId).toBe('');
  });
});

describe('file requests', () => {
  it('send the name in any language and the token', async () => {
    const fetched = reply(safe);
    await addFile(
      {
        id: 'one',
        path: 'Orçamento.txt',
        area: 'ceo-private',
        agentId: null,
        taskIds: [],
      },
      new Blob(['x']),
      'token',
    );
    const headers = new Headers(fetched.mock.calls[0]?.[1]?.headers);
    expect(headers.get('x-csrf-token')).toBe('token');
    expect(
      decodeURIComponent(headers.get(FILE_DETAILS_HEADER) ?? ''),
    ).toContain('Orçamento.txt');
  });

  it.each([
    [401, 'not_authenticated', 'signed_out'],
    [403, 'csrf_failed', 'signed_out'],
    [409, 'name_taken', 'name_taken'],
    [409, 'file_damaged', 'damaged'],
    [413, 'file_too_large', 'too_large'],
    [500, 'internal_error', 'unreachable'],
  ])('explain %i %s', async (status, error, failure) => {
    reply({ error }, status);
    expect(await deleteFile('one', 'token')).toBe(failure);
    expect(await loadContent('one')).toBe(failure);
  });
});

describe('what is shown of a file', () => {
  it('is only text, also its name', () => {
    const { files } = listOf(file) as unknown as FileList;
    const markup = renderToStaticMarkup(createElement(FileTable, { files }));
    expect(markup).toContain('&lt;b&gt;Plan');
    expect(markup).not.toContain('<b>');
    expect(markup).toContain(enGB.files.areas['own-workspace']);
    expect(markup).toContain('Will');
  });

  it('can be read in older encodings too', () => {
    const bytes = (...values: number[]) => new Uint8Array(values).buffer;
    expect(decodeText(bytes(0xc3, 0xa1))).toBe('á');
    expect(decodeText(bytes(0xe1))).toBe('á');
  });

  it('has a size in the chosen language', () => {
    expect(createFormat('en-GB').size(1536)).toBe('1.5 kB');
    expect(createFormat('pt-BR').size(2.5 * 1024 ** 2)).toBe('2,5 MB');
    expect(createFormat('en-GB').size(12)).toBe('12 bytes');
  });
});
