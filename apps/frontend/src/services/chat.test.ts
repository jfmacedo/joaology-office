import type { ChatEvent, ChatTurn } from '@office/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askAgent, changeConversation, loadConversation } from './chat.ts';

const turn: ChatTurn = {
  id: 1,
  question: 'Olá?',
  answer: '',
  state: 'reading',
};
const EVENTS: ChatEvent[] = [
  { type: 'start', turn, readFrom: 0 },
  { type: 'text', text: 'Olá, João!' },
  { type: 'end', turn: { ...turn, answer: 'Olá, João!', state: 'complete' } },
];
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

/** Sends the bytes in pieces that ignore lines and characters. */
function streamOf(text: string, size = 7) {
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let at = 0; at < bytes.length; at += size) {
          controller.enqueue(bytes.slice(at, at + size));
        }
        controller.close();
      },
    }),
  );
}

const lines = (events: readonly unknown[]) =>
  events.map((event) => `${JSON.stringify(event)}\n`).join('');

async function ask(response: () => Promise<Response>) {
  const mock = mockFetch(response);
  const events: ChatEvent[] = [];
  const failure = await askAgent(QUESTION, (event) => events.push(event));
  return { mock, events, failure };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('asking an employee', () => {
  it.each([1, 7, 10_000])(
    'reads a stream in pieces of %i bytes',
    async (size) => {
      const { events, failure } = await ask(() =>
        Promise.resolve(streamOf(lines(EVENTS), size)),
      );
      expect(failure).toBeUndefined();
      expect(events).toEqual(EVENTS);
    },
  );

  it('sends the message in the body, with the CSRF token', async () => {
    const { mock } = await ask(() => Promise.resolve(streamOf(lines(EVENTS))));
    const [url, init] = mock.mock.calls[0]!;
    expect(url).toBe('/api/conversations/agent-01/messages');
    expect(init?.body).toBe('{"text":"Olá?","language":"pt-BR"}');
    expect(new Headers(init?.headers).get('x-csrf-token')).toBe('token');
  });

  it.each([
    ['a stream that breaks off', lines(EVENTS.slice(0, 2))],
    ['an unknown event', lines([EVENTS[0], { type: 'run', tool: 'shell' }])],
    ['something else', '<html></html>\n'],
  ])('reports %s', async (_, text) => {
    const { failure, events } = await ask(() =>
      Promise.resolve(streamOf(text)),
    );
    expect(failure).toBe('unreachable');
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'end' }));
  });

  it.each([
    [401, 'signed_out'],
    [403, 'signed_out'],
    [502, 'unreachable'],
  ])('reports status %i as %s', async (status, expected) => {
    const answer = () => Promise.resolve(new Response('', { status }));
    expect((await ask(answer)).failure).toBe(expected);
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
