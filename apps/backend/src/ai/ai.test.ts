// Offline: a small synthetic server on loopback stands in for Ollama.
import { once } from 'node:events';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import {
  AI_STATUS_PATH,
  type AiActivity,
  type ModelChoice,
} from '@office/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOST } from '../config.ts';
import { expectError, MOCK_SETTINGS, startTestOffice } from '../testing.ts';
import { chooseModel, createAi, type AiJob } from './ai.ts';
import { MOCK_LABEL } from './mock.ts';
import { AiError } from './provider.ts';
import { readSettings } from './settings.ts';

const MODEL = 'test-model:1b';
const JOB: AiJob = {
  agentId: 'agent-01',
  activity: 'conversation',
  messages: [{ role: 'user', content: 'private synthetic prompt' }],
};

const cleanUp: (() => Promise<void>)[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const step of cleanUp.splice(0).toReversed()) await step();
});

type Answer = (
  response: ServerResponse,
  body: Record<string, unknown>,
) => void | Promise<void>;

const line = (value: unknown) => `${JSON.stringify(value)}\n`;
const part = (content: string) => line({ message: { content }, done: false });
const LAST = {
  message: { content: '' },
  done: true,
  done_reason: 'stop',
  prompt_eval_count: 7,
  eval_count: 2,
  eval_duration: 5e8,
};

const greet: Answer = (response) => {
  response.end(part('Olá, ') + part('João') + line(LAST));
};

async function startServer(
  handle: (request: IncomingMessage, response: ServerResponse) => void,
) {
  const server = createServer(handle);
  server.listen(0, HOST);
  await once(server, 'listening');
  cleanUp.push(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  });
  const { port } = server.address() as AddressInfo;
  return `http://${HOST}:${port}`;
}

/** What Ollama 0.40 answers, reduced to the fields that are used. */
async function startOllama(
  chat: Answer = greet,
  models: unknown = [{ name: MODEL, digest: 'abc' }],
) {
  const requests: string[] = [];
  const bodies: Record<string, unknown>[] = [];
  const url = await startServer((request, response) => {
    void (async () => {
      requests.push(request.url ?? '');
      if (request.url === '/api/version') {
        response.end(line({ version: '0.0.1' }));
      } else if (request.url === '/api/tags') {
        response.end(line({ models }));
      } else {
        let text = '';
        for await (const chunk of request) text += String(chunk);
        const body = JSON.parse(text) as Record<string, unknown>;
        bodies.push(body);
        await chat(response, body);
      }
    })();
  });
  return { url, requests, bodies };
}

const settingsFor = (url: string, more: object = {}) =>
  readSettings({
    providers: { local: { type: 'ollama', url } },
    models: { standard: { provider: 'local', name: MODEL } },
    ...more,
  });

async function problemOf(work: Promise<unknown>): Promise<string> {
  const error: unknown = await work.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(AiError);
  expect(String(error)).not.toContain('private');
  return (error as AiError).problem;
}

describe('local model', () => {
  it('passes on the wanted form of an answer', async () => {
    const { url, bodies } = await startOllama();
    const schema = { type: 'object' };
    await createAi(settingsFor(url)).generate({ ...JOB, schema });
    expect(bodies[0]).toMatchObject({ format: schema });
  });

  it('streams an answer and reports what it took', async () => {
    const { url, bodies } = await startOllama();
    const parts: string[] = [];
    const answer = await createAi(settingsFor(url)).generate({
      ...JOB,
      onText: (text) => parts.push(text),
    });
    expect(parts).toEqual(['Olá, ', 'João']);
    expect(answer).toMatchObject({
      text: 'Olá, João',
      complete: true,
      simulated: false,
      model: MODEL,
      promptTokens: 7,
      outputTokens: 2,
      outputMs: 500,
    });
    expect(bodies).toEqual([
      {
        model: MODEL,
        messages: JOB.messages,
        think: false,
        truncate: false,
        shift: false,
        options: { num_ctx: 4096, num_predict: 1024, temperature: 0.3 },
      },
    ]);
  });

  it('reads characters that arrive in two pieces', async () => {
    const { url } = await startOllama(async (response) => {
      const bytes = Buffer.from(part('ação') + line(LAST));
      const middle = bytes.indexOf('ç') + 1;
      response.write(bytes.subarray(0, middle));
      await new Promise((resolve) => setTimeout(resolve, 20));
      response.end(bytes.subarray(middle));
    });
    const { text } = await createAi(settingsFor(url)).generate(JOB);
    expect(text).toBe('ação');
  });

  it('limits the length, and says when an answer is not complete', async () => {
    const { url, bodies } = await startOllama((response) => {
      response.end(part('One') + line({ ...LAST, done_reason: 'length' }));
    });
    const ai = createAi(settingsFor(url));
    const answer = await ai.generate({ ...JOB, maxTokens: 1e6 });
    expect(answer.complete).toBe(false);
    expect(bodies[0]?.options).toMatchObject({ num_predict: 1024 });
  });

  it('runs one generation at a time, in the order of asking', async () => {
    const finish: (() => void)[] = [];
    const { url, bodies } = await startOllama((response) => {
      finish.push(() => response.end(part('Done') + line(LAST)));
    });
    const other = await startOllama();
    // A second local provider shares the same place.
    const ai = createAi(
      settingsFor(url, {
        providers: {
          local: { type: 'ollama', url },
          other: { type: 'ollama', url: other.url },
        },
        models: {
          standard: { provider: 'local', name: MODEL },
          second: { provider: 'other', name: MODEL },
        },
        agents: { 'agent-02': 'second' },
      }),
    );
    const first = ai.generate(JOB);
    const second = ai.generate({ ...JOB, agentId: 'agent-02' });
    const third = ai.generate({ ...JOB, agentId: 'agent-03' });
    expect(await problemOf(ai.generate(JOB))).toBe('busy');
    await vi.waitFor(() => {
      expect(finish).toHaveLength(1);
    }, 10_000);
    expect(ai.queue().map(({ state }) => state)).toEqual([
      'reading',
      'waiting',
      'waiting',
    ]);
    expect(other.requests).toEqual([]);
    finish[0]!();
    expect((await first).text).toBe('Done');
    expect((await second).text).toBe('Olá, João');
    await vi.waitFor(() => {
      expect(finish).toHaveLength(2);
    }, 10_000);
    finish[1]!();
    expect((await third).text).toBe('Done');
    expect(bodies).toHaveLength(2);
    expect(ai.queue()).toEqual([]);
  });

  it('goes on with the next request after a problem', async () => {
    let count = 0;
    const { url } = await startOllama((response, body) => {
      count++;
      // Too slow, then broken, then a normal answer.
      if (count === 1) response.write(part('One'));
      else if (count === 2) response.end('<html>');
      else return greet(response, body);
    });
    const ai = createAi(settingsFor(url), { answerMs: 100 });
    const ask = (agentId: string) => ai.generate({ ...JOB, agentId });
    const [slow, broken, fine] = [
      problemOf(ask('agent-01')),
      problemOf(ask('agent-02')),
      ask('agent-03'),
    ];
    expect(await slow).toBe('timeout');
    expect(await broken).toBe('failed');
    expect((await fine).text).toBe('Olá, João');
  });
});

describe('problems', () => {
  it('stops the model when the work is cancelled', async () => {
    let closed = false;
    const { url } = await startOllama((response) => {
      response.once('close', () => (closed = true));
      response.write(part('One'));
    });
    const ai = createAi(settingsFor(url));
    const controller = new AbortController();
    const work = ai.generate({
      ...JOB,
      signal: controller.signal,
      onText: () => {
        controller.abort();
      },
    });
    expect(await problemOf(work)).toBe('cancelled');
    await vi.waitFor(() => {
      expect(closed).toBe(true);
    }, 10_000);
  });

  it('stops the model for the emergency pause, and asks it nothing more', async () => {
    let closed = false;
    const { url, bodies } = await startOllama((response) => {
      response.once('close', () => (closed = true));
      response.write(part('One'));
    });
    const ai = createAi(settingsFor(url));
    const running = ai.generate({
      ...JOB,
      onText: () => {
        ai.pause();
      },
    });
    const waiting = ai.generate({ ...JOB, agentId: 'agent-02' });
    expect(await Promise.all([running, waiting].map(problemOf))).toEqual([
      'paused',
      'paused',
    ]);
    await vi.waitFor(() => {
      expect(closed).toBe(true);
    }, 10_000);
    expect(await problemOf(ai.generate(JOB))).toBe('paused');
    expect(bodies).toHaveLength(1);
  });

  it.each(['cancelled', 'timeout'])(
    'still stops after the memory was cleaned up: %s',
    async (reason) => {
      setFlagsFromString('--expose-gc');
      const cleanMemory = runInNewContext('gc') as () => void;
      let closed = false;
      const { url } = await startOllama((response) => {
        const timer = setInterval(() => response.write(part('x')), 5);
        response.once('close', () => {
          clearInterval(timer);
          closed = true;
        });
      });
      const ai = createAi(settingsFor(url), {
        answerMs: reason === 'timeout' ? 300 : 60_000,
      });
      const controller = new AbortController();
      const problem = problemOf(
        ai.generate({ ...JOB, signal: controller.signal }),
      );
      for (let count = 0; count < 5; count++) {
        await new Promise((resolve) => setTimeout(resolve, 20));
        cleanMemory();
      }
      if (reason === 'cancelled') controller.abort();
      expect(await problem).toBe(reason);
      await vi.waitFor(() => {
        expect(closed).toBe(true);
      }, 10_000);
    },
  );

  it('asks nobody if the work was cancelled before', async () => {
    const { url, requests } = await startOllama();
    const work = createAi(settingsFor(url)).generate({
      ...JOB,
      signal: AbortSignal.abort(),
    });
    expect(await problemOf(work)).toBe('cancelled');
    expect(requests).toEqual([]);
  });

  it('gives up after a time, and is free again', async () => {
    const { url } = await startOllama((response) => {
      response.write(part('One'));
    });
    const ai = createAi(settingsFor(url), { answerMs: 50 });
    expect(await problemOf(ai.generate(JOB))).toBe('timeout');
    expect(await problemOf(ai.generate(JOB))).toBe('timeout');
  });

  it.each<[string, Answer, string]>([
    [
      'a prompt that is too long',
      (response) => {
        response.statusCode = 400;
        response.end(line({ error: 'longer than the context length' }));
      },
      'too_long',
    ],
    [
      'an answer that ends early',
      (response) => {
        response.end(part('One'));
      },
      'failed',
    ],
    [
      'an error in the middle',
      (response) => {
        response.end(part('One') + line({ error: 'private' }));
      },
      'failed',
    ],
    [
      'something that is not JSON',
      (response) => {
        response.end('<html>private</html>');
      },
      'failed',
    ],
    [
      'an answer from the cloud',
      (response) => {
        response.end(line({ ...LAST, remote_host: 'https://example.com' }));
      },
      'cloud_model',
    ],
  ])('reports %s', async (_name, chat, problem) => {
    const { url } = await startOllama(chat);
    const work = createAi(settingsFor(url)).generate(JOB);
    expect(await problemOf(work)).toBe(problem);
  });

  it('refuses missing and cloud models before sending the prompt', async () => {
    const cloud = { name: MODEL, digest: 'abc', remote_host: 'https://x.test' };
    for (const [models, problem] of [
      [[], 'model_missing'],
      [[cloud], 'cloud_model'],
    ] as const) {
      const { url, bodies } = await startOllama(greet, models);
      const ai = createAi(settingsFor(url));
      expect(await problemOf(ai.generate(JOB))).toBe(problem);
      expect(await ai.status()).toMatchObject({ status: 'problem', problem });
      expect(bodies).toEqual([]);
    }
  });

  it('does not follow a redirect', async () => {
    const other = await startOllama();
    const url = await startServer((request, response) => {
      response.writeHead(307, { location: other.url + String(request.url) });
      response.end();
    });
    const ai = createAi(settingsFor(url));
    expect(await problemOf(ai.generate(JOB))).toBe('unavailable');
    expect(other.requests).toEqual([]);
  });

  it('never tries another provider or model', async () => {
    const other = await startOllama();
    const stopped = await startServer(() => {});
    await cleanUp.pop()?.();
    const ai = createAi(
      settingsFor(stopped, {
        providers: {
          local: { type: 'ollama', url: stopped },
          other: { type: 'ollama', url: other.url },
          test: { type: 'mock' },
        },
        models: {
          standard: { provider: 'local', name: MODEL },
          spare: { provider: 'other', name: MODEL },
          mock: { provider: 'test', name: 'mock:1' },
        },
      }),
    );
    expect(await problemOf(ai.generate(JOB))).toBe('unavailable');
    expect(await ai.status()).toEqual({
      status: 'problem',
      problem: 'unavailable',
      provider: 'local',
      service: 'Ollama',
      local: true,
      model: MODEL,
      simulated: false,
    });
    expect(other.requests).toEqual([]);
  });

  it('asks nobody while the AI is disabled', async () => {
    const { url, requests } = await startOllama();
    const ai = createAi(settingsFor(url, { enabled: false }));
    expect(await problemOf(ai.generate(JOB))).toBe('disabled');
    expect(await ai.status()).toEqual({ status: 'disabled' });
    expect(requests).toEqual([]);
  });
});

describe('choice of the model', () => {
  const settings = readSettings({
    models: {
      standard: { provider: 'local', name: 'a:1' },
      small: { provider: 'local', name: 'b:1' },
      special: { provider: 'local', name: 'c:1' },
    },
    agents: { 'agent-02': 'small' },
    activities: {
      'agent-02': { plan: 'special' },
      'agent-03': { plan: 'small' },
    },
  });
  const nameFor = (
    agentId: string,
    activity: AiActivity,
    taskModel?: ModelChoice,
  ) => chooseModel(settings, { agentId, activity, taskModel }).name;

  it('goes from the task to the activity to the agent to the default', () => {
    const task = { provider: 'local', model: 'd:1' };
    expect(nameFor('agent-02', 'plan', task)).toBe('d:1');
    expect(nameFor('agent-02', 'plan')).toBe('c:1');
    expect(nameFor('agent-02', 'task')).toBe('b:1');
    expect(nameFor('agent-01', 'plan')).toBe('a:1');
    // An activity also counts without a model of the employee.
    expect(nameFor('agent-03', 'plan')).toBe('b:1');
    expect(nameFor('agent-03', 'report')).toBe('a:1');
  });

  it('does not replace an unknown model by the next one', () => {
    for (const provider of ['unknown', 'constructor']) {
      expect(() =>
        nameFor('agent-01', 'task', { provider, model: 'a:1' }),
      ).toThrow('model_missing');
    }
    const broken = { ...settings, agents: { 'agent-02': 'constructor' } };
    expect(() =>
      chooseModel(broken, { agentId: 'agent-02', activity: 'task' }),
    ).toThrow('model_missing');
  });
});

describe('mock', () => {
  it('labels every answer', async () => {
    const answer = await createAi(MOCK_SETTINGS).generate(JOB);
    expect(answer.simulated).toBe(true);
    expect(answer.text.startsWith(MOCK_LABEL)).toBe(true);
    expect(answer.text).not.toContain('private');
  });
});

describe('AI status in the API', () => {
  it('needs a session, and says when answers are invented', async () => {
    const office = await startTestOffice();
    cleanUp.push(() => office.stop());
    const address = office.baseUrl + AI_STATUS_PATH;
    await expectError(await fetch(address), 401, 'not_authenticated');
    const { cookie } = await office.setUp();
    const response = await fetch(address, { headers: { cookie } });
    expect(await response.json()).toEqual({
      status: 'ready',
      provider: 'test',
      service: 'Mock',
      local: true,
      model: 'mock:1',
      version: 'mock',
      simulated: true,
    });
  });
});
