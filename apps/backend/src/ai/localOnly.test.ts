// Words of files and a model that is not on this computer. There is none yet,
// so the mock plays one. Synthetic data only.
import { expect, it, vi } from 'vitest';
import { MOCK_SETTINGS, TEST_ORIGIN } from '../testing.ts';
import { createAi } from './ai.ts';
import type { AiProvider } from './provider.ts';

const sent = vi.hoisted(() => [] as string[]);
vi.mock('./mock.ts', async (original) => {
  const { createMock } = await original<typeof import('./mock.ts')>();
  return {
    createMock: (): AiProvider => {
      const mock = createMock();
      return {
        ...mock,
        local: false,
        generate: (request, ...others) => {
          sent.push(JSON.stringify(request));
          return mock.generate(request, ...others);
        },
      };
    },
  };
});

const job = {
  agentId: 'agent-02',
  activity: 'task',
  messages: [{ role: 'user', content: 'Synthetic rent 812' }],
} as const;

it('sends nothing that holds words of a file', async () => {
  const ai = createAi(MOCK_SETTINGS);
  const onStart = vi.fn(() => undefined);
  await expect(
    ai.generate({ ...job, onStart, holdsFiles: () => true }),
  ).rejects.toMatchObject({
    problem: 'local_only',
    origin: { provider: TEST_ORIGIN.provider },
  });
  // So that the attempt is recorded with its model.
  expect(onStart).toHaveBeenCalledTimes(1);
  expect(sent).toEqual([]);
});

it('asks only when the messages are complete', async () => {
  const ai = createAi(MOCK_SETTINGS);
  let holds = false;
  const onStart = () => {
    holds = true;
    return undefined;
  };
  await expect(
    ai.generate({ ...job, onStart, holdsFiles: () => holds }),
  ).rejects.toMatchObject({ problem: 'local_only' });
  expect(sent).toEqual([]);
  await ai.generate({ ...job, holdsFiles: () => false });
  expect(sent).toHaveLength(1);
});
