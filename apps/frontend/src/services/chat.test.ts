import type { ChatTurn } from '@office/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  loadConversation,
  loadConversations,
  sendMessage,
  stopAnswer,
} from './chat.ts';

const turn: ChatTurn = {
  id: 1,
  question: 'Olá?',
  answer: '',
  state: 'reading',
  createdAt: 1,
};
const summary = {
  id: 'one',
  agentId: 'agent-01',
  title: 'Olá?',
  hasContext: false,
  archivedAt: null,
  messages: 1,
  createdAt: 1,
  updatedAt: 1,
  version: 1,
};
const QUESTION = { text: 'Olá?', language: 'pt-BR', after: 7 } as const;

function mockFetch(answer: () => Promise<Response>) {
  const mock = vi.fn<typeof fetch>(answer);
  vi.stubGlobal('fetch', mock);
  return mock;
}

async function ask(status: number, error?: string) {
  const mock = mockFetch(() =>
    Promise.resolve(
      status === 202
        ? new Response(null, { status })
        : Response.json({ error }, { status }),
    ),
  );
  return { mock, failure: await sendMessage('one', QUESTION, 'token') };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('asking an employee', () => {
  it('sends the message in the body, with the CSRF token', async () => {
    const { mock, failure } = await ask(202);
    expect(failure).toBeUndefined();
    const [url, init] = mock.mock.calls[0]!;
    expect(url).toBe('/api/conversations/one/messages');
    expect(init?.body).toBe('{"text":"Olá?","language":"pt-BR","after":7}');
    expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
  });

  it.each([
    [401, 'not_authenticated', 'signed_out'],
    [403, 'csrf_failed', 'signed_out'],
    [404, 'not_found', 'outdated'],
    [409, 'already_answering', 'already_answering'],
    [409, 'archived', 'archived'],
    [409, 'outdated', 'outdated'],
    [423, 'office_paused', 'paused'],
    [502, undefined, 'unreachable'],
  ])('reports status %i, %s, as %s', async (status, error, expected) => {
    expect((await ask(status, error)).failure).toBe(expected);
    expect(await loadConversation('one')).toBe(expected);
    expect(await stopAnswer('one', 'token')).toBe(expected);
  });
});

describe('loading a conversation', () => {
  it('accepts only complete conversations', async () => {
    const valid = {
      ...summary,
      context: '',
      earlier: false,
      turns: [turn],
      readFrom: 0,
      ai: { status: 'disabled' },
    };
    for (const [body, expected] of [
      [valid, valid],
      [{ ...valid, ai: { status: 'ready' } }, 'unreachable'],
      [{ ...valid, turns: [{ ...turn, state: 'x' }] }, 'unreachable'],
      [summary, 'unreachable'],
      [[], 'unreachable'],
    ] as const) {
      mockFetch(() => Promise.resolve(Response.json(body)));
      expect(await loadConversation('one')).toEqual(expected);
    }
    mockFetch(() => Promise.resolve(Response.json([summary])));
    expect(await loadConversations()).toEqual([summary]);
  });
});
