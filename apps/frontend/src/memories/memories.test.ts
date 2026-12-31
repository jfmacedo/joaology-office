import type { Memory, MemoryList } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileStore } from '../files/fileStore.ts';
import { FilesPage } from '../pages/FilesPage.tsx';
import {
  addMemory,
  chooseMemoryMode,
  deleteMemory,
  suggestMemories,
} from '../services/memories.ts';
import { createMemoryStore, memoryStore } from './memoryStore.ts';

const memory: Memory = {
  id: 'one',
  kind: 'preference',
  text: '<b>Short</b> answers',
  audience: { type: 'private', agentId: 'agent-02' },
  version: 1,
  createdAt: 1,
  updatedAt: 1,
};
const origin = {
  agentId: 'agent-01',
  source: { type: 'conversation' },
  model: 'mock:1',
  simulated: true,
} as const;
const list = (change: Partial<MemoryList> = {}): MemoryList => ({
  memories: [memory],
  suggestions: [],
  mode: 'manual',
  automaticAvailable: false,
  ...change,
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
  memoryStore.reset();
  fileStore.reset();
});

describe('memory store', () => {
  it('keeps what is known while the connection is lost, but says so', async () => {
    const store = createMemoryStore();
    reply(list());
    await store.load();
    expect(store.getState()).toMatchObject({ current: true });
    store.disconnect();
    expect(store.getState().current).toBe(false);
    expect(store.getState().list?.memories).toHaveLength(1);
    store.reset();
    expect(store.getState().list).toBeUndefined();
  });

  it('refuses an answer that is not a list', async () => {
    const store = createMemoryStore();
    reply({ ...list(), memories: [{ ...memory, audience: { type: 'all' } }] });
    expect(await store.load()).toBe('unreachable');
    expect(store.getState().list).toBeUndefined();
  });
});

describe('memory requests', () => {
  it.each([
    [422, 'contains_secret', 'secret'],
    [409, 'outdated', 'outdated'],
    [409, 'storage_full', 'storage_full'],
    [401, 'not_authenticated', 'signed_out'],
    [500, 'internal_error', 'unreachable'],
  ])('explain %i %s', async (status, error, failure) => {
    reply({ error }, status);
    expect(await addMemory(memory, 'token')).toBe(failure);
  });

  it('send the token with every change', async () => {
    const fetched = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    vi.stubGlobal('fetch', fetched);
    expect(await deleteMemory('one', 'token')).toBe(true);
    expect(await chooseMemoryMode('manual', 'token')).toBe(true);
    for (const [, init] of fetched.mock.calls) {
      expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
    }
  });

  it('take only a valid result of a suggestion', async () => {
    const request = {
      agentId: 'agent-01',
      source: { type: 'conversation', conversationId: 'one' },
      language: 'en-GB',
    } as const;
    reply({ count: 1, withheld: false });
    expect(await suggestMemories(request, 't')).toMatchObject({ count: 1 });
    reply({ count: 1, withheld: false, problem: 'unknown' });
    expect(await suggestMemories(request, 't')).toBe('unreachable');
  });
});

describe('the memories on the Files page', () => {
  async function render(answer: MemoryList) {
    reply(answer);
    await memoryStore.load();
    fileStore.show({ part: 'memories' });
    return renderToStaticMarkup(createElement(FilesPage));
  }

  it('show words as text only, and for whom they are', async () => {
    const markup = await render(list());
    expect(markup).toContain('&lt;b&gt;Short&lt;/b&gt; answers');
    expect(markup).toContain('Will');
    expect(markup).not.toContain('Waiting for your confirmation');
  });

  it('offer automatic only as planned', async () => {
    const markup = await render(list());
    expect(markup).toMatch(/<input[^>]*disabled=""[^>]*value="automatic"/);
    expect(markup).toContain('Planned');
    const later = await render(list({ automaticAvailable: true }));
    expect(later).not.toMatch(/<input[^>]*disabled=""[^>]*value="automatic"/);
  });

  it('ask for a decision about suggestions, and label invented ones', async () => {
    const markup = await render(
      list({
        memories: [],
        suggestions: [
          { ...origin, id: 's', kind: 'fact', text: 'Aurora', createdAt: 1 },
        ],
      }),
    );
    expect(markup).toContain('Waiting for your confirmation');
    expect(markup).toContain('invented test answers');
  });

  it('mark what an AI has written', async () => {
    const suggested = { ...origin, edited: false, automatic: false };
    const markup = await render(list({ memories: [{ ...memory, suggested }] }));
    expect(markup).toContain('<span class="badge">AI</span>');
  });
});
