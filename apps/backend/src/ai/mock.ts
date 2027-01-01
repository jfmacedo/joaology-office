import type { AiProvider } from './provider.ts';

export const MOCK_LABEL = '[Mock answer, not from an AI model]';

/** Invented answers for tests. Always the same, and always labelled. */
export function createMock(): AiProvider {
  return {
    service: 'Mock',
    local: true,
    simulated: true,

    list() {
      return Promise.resolve([{ name: 'mock:1' }, { name: 'mock:2' }]);
    },

    check() {
      return Promise.resolve({ version: 'mock', digest: 'mock' });
    },

    generate({ messages }, signal, onText) {
      signal.throwIfAborted();
      const text = `${MOCK_LABEL} Received ${String(messages.length)} message(s).`;
      onText?.(text);
      return Promise.resolve({
        text,
        complete: true,
        promptTokens: 0,
        outputTokens: 0,
        loadMs: 0,
        promptMs: 0,
        outputMs: 0,
      });
    },
  };
}
