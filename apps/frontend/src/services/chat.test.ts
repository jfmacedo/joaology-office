import type { ChatTurn } from '@office/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askAgent, changeConversation, loadConversation } from './chat.ts';

const turn: ChatTurn = {
  id: 1,
  question: 'Olá?',
  answer: '',
  state: 'reading',
};
const QUESTION = {
  agentId: 'agent-01',
  text: 'Olá?',
  language: 'pt-BR',
  csrfToken: 'token',
} as const;

function mockFetch(answer: () => Promise<Response>) {
  const mock = vi.fn<typeof fetch>(answer);
  vi.stubGlobal('fetch', mock);
  return mock;
}

async function ask(status: number) {
  const mock = mockFetch(() => Promise.resolve(new Response(null, { status })));
  return { mock, failure: await askAgent(QUESTION) };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('asking an employee', () => {
  it('sends the message in the body, with the CSRF token', async () => {
    const { mock, failure } = await ask(202);
    expect(failure).toBeUndefined();
    const [url, init] = mock.mock.calls[0]!;
    expect(url).toBe('/api/conversations/agent-01/messages');
    expect(init?.body).toBe('{"text":"Olá?","language":"pt-BR"}');
    expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
  });

  it.each([
    [401, 'signed_out'],
    [403, 'signed_out'],
    [409, 'already_answering'],
    [502, 'unreachable'],
  ])('reports status %i as %s', async (status, expected) => {
    expect((await ask(status)).failure).toBe(expected);
    expect(await loadConversation('agent-01')).toBe(expected);
    expect(await changeConversation('agent-01', 'stop', 'token')).toBe(
      expected,
    );
  });
});

describe('loading a conversation', () => {
  it('accepts only complete conversations', async () => {
    const valid = { turns: [turn], readFrom: 0, ai: { status: 'disabled' } };
    for (const [body, expected] of [
      [valid, valid],
      [{ ...valid, ai: { status: 'ready' } }, 'unreachable'],
      [{ ...valid, turns: [{ ...turn, state: 'x' }] }, 'unreachable'],
      [[], 'unreachable'],
    ] as const) {
      mockFetch(() => Promise.resolve(Response.json(body)));
      expect(await loadConversation('agent-01')).toEqual(expected);
    }
  });
});
