// The CEO's choice of models. Offline, with a synthetic provider on loopback.
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AGENTS_PATH,
  AI_ACTIVITIES,
  AI_SETTINGS_PATH,
  isAiSettingsView,
  isTask,
  modelFor,
  TASKS_PATH,
  type AiSettingsView,
} from '@office/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST } from '../config.ts';
import { expectError, ORIGIN, startTestOffice } from '../testing.ts';
import { chooseModel, createAi } from './ai.ts';
import { createModelSettings, readSettingsChange } from './modelSettings.ts';
import { AiError } from './provider.ts';
import { DEFAULT_SETTINGS, parseSettings, readSettings } from './settings.ts';
import {
  createSettingsFile,
  createSettingsMemory,
  type SettingsStore,
} from './settingsFile.ts';

const SETTINGS = readSettings({
  providers: { test: { type: 'mock' }, other: { type: 'mock' } },
  models: { standard: { provider: 'test', name: 'mock:1' } },
});
const ONE = { provider: 'test', model: 'mock:1' };
const TWO = { provider: 'test', model: 'mock:2' };
const WILL = 'agent-02';

function setUp(
  settings = SETTINGS,
  store: SettingsStore = createSettingsMemory(JSON.stringify(settings)),
) {
  const ai = createAi(settings);
  const onChange = vi.fn();
  const models = createModelSettings({
    ai,
    store,
    isEmployee: (id) => id === WILL || id === 'agent-01',
    onChange,
  });
  const change = async (
    wanted: { defaultModel: typeof ONE } | object,
  ): Promise<AiSettingsView> => {
    const { version } = await models.view();
    const result = await models.change({
      version,
      ...wanted,
    } as Parameters<typeof models.change>[0]);
    if (typeof result === 'string') throw new Error(result);
    return result;
  };
  return { ai, store, models, change, onChange };
}

describe('the choice of models', () => {
  it('is saved, counts at once, and is the same after a restart', async () => {
    const { ai, store, change, onChange } = setUp();
    const view = await change({
      agentId: WILL,
      model: TWO,
      activities: { plan: ONE, report: { provider: 'other', model: 'mock:2' } },
    });
    expect(isAiSettingsView(view)).toBe(true);
    expect(onChange).toHaveBeenCalledOnce();
    await change({ defaultModel: { provider: 'other', model: 'mock:1' } });
    for (const settings of [ai.settings(), parseSettings(store.read())]) {
      const used = (agentId: string, activity: 'plan' | 'report' | 'task') => {
        const { provider, name } = chooseModel(settings, { agentId, activity });
        return `${provider} ${name}`;
      };
      expect(used(WILL, 'plan')).toBe('test mock:1');
      expect(used(WILL, 'report')).toBe('other mock:2');
      expect(used(WILL, 'task')).toBe('test mock:2');
      expect(used('agent-01', 'plan')).toBe('other mock:1');
    }
    const answer = await ai.generate({
      agentId: WILL,
      activity: 'report',
      messages: [{ role: 'user', content: 'Hello' }],
    });
    expect(answer).toMatchObject({ provider: 'other', model: 'mock:2' });
  });

  it('is shown in the same order in which it is used', async () => {
    const { ai, change } = setUp();
    const view = await change({
      agentId: WILL,
      model: TWO,
      activities: { memory: { provider: 'other', model: 'mock:1' } },
    });
    for (const agentId of [WILL, 'agent-01', 'constructor']) {
      for (const activity of AI_ACTIVITIES) {
        for (const taskModel of [undefined, { ...TWO, provider: 'other' }]) {
          const { provider, name } = chooseModel(ai.settings(), {
            agentId,
            activity,
            taskModel,
          });
          expect(modelFor(view, agentId, activity, taskModel).choice).toEqual({
            provider,
            model: name,
          });
        }
      }
    }
  });

  it('can go back to the model of the office', async () => {
    const { ai, change } = setUp();
    await change({ agentId: WILL, model: TWO, activities: { task: TWO } });
    await change({ agentId: WILL, activities: {} });
    expect(ai.settings()).toMatchObject({ agents: {}, activities: {} });
  });

  it('never takes a model that isn’t there, or another one instead', async () => {
    const { ai, store, models } = setUp();
    const before = store.read();
    const { version } = await models.view();
    for (const wrong of [
      { provider: 'test', model: 'mock:3' },
      { provider: 'claude', model: 'mock:1' },
      { provider: 'constructor', model: 'mock:1' },
    ]) {
      for (const change of [
        { defaultModel: wrong },
        { agentId: WILL, model: wrong, activities: {} },
        { agentId: WILL, activities: { plan: wrong } },
      ]) {
        expect(await models.change({ version, ...change })).toBe(
          'model_unavailable',
        );
      }
    }
    expect(
      await models.change({ version, agentId: 'agent-06', activities: {} }),
    ).toBe('not_found');
    expect(store.read()).toBe(before);
    expect(ai.settings()).toEqual(SETTINGS);
  });

  it('never takes a model that isn’t on this computer', async () => {
    const { ai, store } = setUp();
    const models = createModelSettings({
      ai: {
        ...ai,
        list: async () =>
          (await ai.list()).map((one) => ({ ...one, local: false })),
      },
      store,
      isEmployee: () => true,
      onChange: () => {},
    });
    const { version } = await models.view();
    expect(await models.change({ version, defaultModel: TWO })).toBe(
      'model_unavailable',
    );
  });

  it('is refused if it is based on an earlier one', async () => {
    const { models, change } = setUp();
    const { version } = await models.view();
    await change({ agentId: WILL, model: TWO, activities: {} });
    expect(await models.change({ version, defaultModel: TWO })).toBe(
      'outdated',
    );
    // Two at the same moment: only one of them counts.
    const now = (await models.view()).version;
    const both = await Promise.all([
      models.change({ version: now, defaultModel: TWO }),
      models.change({
        version: now,
        agentId: 'agent-01',
        model: TWO,
        activities: {},
      }),
    ]);
    expect(both.filter((one) => one === 'outdated')).toHaveLength(1);
  });

  it('does not change for a request that already waits or runs', async () => {
    const { ai, change } = setUp();
    const starts: string[] = [];
    // One employee has one request at a time, so somebody else is first.
    const ask = (agentId = WILL) =>
      ai.generate({
        agentId,
        activity: 'task',
        messages: [{ role: 'user', content: 'Hello' }],
        onStart: ({ model }) => {
          starts.push(model);
          return undefined;
        },
      });
    const running = ask('agent-01');
    const waiting = ask();
    await change({ agentId: WILL, model: TWO, activities: {} });
    await change({ defaultModel: TWO });
    const answers = await Promise.all([running, waiting]);
    answers.push(await ask());
    expect(answers.map(({ model }) => model)).toEqual([
      'mock:1',
      'mock:1',
      'mock:2',
    ]);
    expect(starts).toEqual(['mock:1', 'mock:1', 'mock:2']);
  });

  it.each([
    null,
    [],
    {},
    { version: 'a' },
    { version: 1, defaultModel: ONE },
    { version: 'a', defaultModel: 'mock:1' },
    { version: 'a', defaultModel: { ...ONE, url: 'http://example.com' } },
    { version: 'a', defaultModel: ONE, agentId: WILL },
    { version: 'a', agentId: WILL },
    { version: 'a', agentId: WILL, activities: { sleep: ONE } },
    { version: 'a', agentId: WILL, activities: {}, providers: {} },
    { version: 'a', agentId: WILL, activities: {}, model: null },
  ])('refuses a request that is not complete: %j', (value) => {
    expect(readSettingsChange(value)).toBeUndefined();
  });
});

describe('the file with the choice', () => {
  let folder: string;
  let path: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'office-test-'));
    path = join(folder, 'ai-settings.json');
  });
  afterEach(() => {
    rmSync(folder, { recursive: true });
  });

  it('is written as a whole, and only for this user', async () => {
    writeFileSync(path, JSON.stringify(SETTINGS), { mode: 0o644 });
    const { change } = setUp(SETTINGS, createSettingsFile(path));
    await change({ agentId: WILL, model: TWO, activities: {} });
    expect(readdirSync(folder)).toEqual(['ai-settings.json']);
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(parseSettings(readFileSync(path, 'utf8')).agents[WILL]).toBeTruthy();
  });

  it('can be missing, and is then created', async () => {
    const settings = { ...DEFAULT_SETTINGS, ...SETTINGS };
    const { change } = setUp(settings, createSettingsFile(path));
    await change({ defaultModel: TWO });
    expect(parseSettings(readFileSync(path, 'utf8')).models).toMatchObject({
      standard: { name: 'mock:1' },
    });
  });

  it('keeps an earlier form, in which there were no activities', () => {
    const { activities, ...old } = {
      ...SETTINGS,
      agents: { [WILL]: 'standard' },
    };
    expect(activities).toEqual({});
    expect(parseSettings(JSON.stringify(old))).toEqual({ ...old, activities });
  });

  it('is never replaced if it is damaged or was edited', async () => {
    for (const [text, problem] of [
      ['{ "enabled": ', 'damaged'],
      [JSON.stringify(SETTINGS), 'changed_outside'],
    ] as const) {
      writeFileSync(path, text);
      const { ai, models } = setUp(SETTINGS, createSettingsFile(path));
      const kept = problem === 'damaged' ? text : `${text}\n\n`;
      writeFileSync(path, kept);
      const view = await models.view();
      expect(view.problem).toBe(problem);
      expect(
        await models.change({ version: view.version, defaultModel: TWO }),
      ).toBe('not_available');
      expect(readFileSync(path, 'utf8')).toBe(kept);
      expect(ai.settings()).toEqual(SETTINGS);
    }
  });

  it('changes nothing if it can’t be written', async () => {
    const store = createSettingsMemory(JSON.stringify(SETTINGS));
    const { ai, change, onChange } = setUp(SETTINGS, {
      ...store,
      write: () => {
        throw new Error('disk full');
      },
    });
    await expect(change({ defaultModel: TWO })).rejects.toThrow('disk full');
    expect(ai.settings()).toEqual(SETTINGS);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('the installed models', () => {
  const list = async (answer: unknown, status = 200) => {
    const server = createServer((_request, response) => {
      response.statusCode = status;
      response.end(JSON.stringify(answer));
    });
    server.listen(0, HOST);
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    try {
      const url = `http://${HOST}:${String(port)}`;
      const providers = { local: { type: 'ollama', url } };
      return (await createAi(readSettings({ providers })).list())[0]!;
    } finally {
      server.closeAllConnections();
      server.close();
    }
  };

  it('leave out everything that would leave this computer', async () => {
    const provider = await list({
      models: [
        { name: 'small:1b', size: 5, digest: 'a' },
        { name: 'large:cloud' },
        { name: 'large:70b-cloud' },
        { name: 'far:1b', remote_host: 'https://example.com' },
        { name: 'bad name' },
        { name: 7 },
        null,
      ],
    });
    expect(provider).not.toHaveProperty('problem');
    expect(provider.models).toEqual([{ name: 'small:1b', size: 5 }]);
  });

  it('say why they can’t be listed', async () => {
    expect(await list({ models: 'none' })).toMatchObject({
      models: [],
      problem: 'failed',
    });
    const closed = readSettings({
      providers: { local: { type: 'ollama', url: `http://${HOST}:1` } },
    });
    expect(await createAi(closed).list()).toMatchObject([
      { id: 'local', models: [], problem: 'unavailable' },
    ]);
  });
});

describe('what was chosen', () => {
  it('is told before the model is asked, and with every failure', async () => {
    const origin = { ...ONE, simulated: true };
    const ai = createAi(SETTINGS);
    const controller = new AbortController();
    const problem = await ai
      .generate({
        agentId: WILL,
        activity: 'task',
        messages: [],
        signal: controller.signal,
        onStart: (told) => {
          expect(told).toEqual(origin);
          controller.abort();
          return undefined;
        },
      })
      .catch((error: unknown) => error);
    expect(problem).toBeInstanceOf(AiError);
    expect(problem).toMatchObject({ problem: 'cancelled', origin });
    // Also if it has never started.
    const early = await ai
      .generate({
        agentId: WILL,
        activity: 'task',
        messages: [],
        signal: AbortSignal.abort(),
      })
      .catch((error: unknown) => error);
    expect(early).toMatchObject({ origin });
    // And missing if nothing could be chosen.
    const none = await ai
      .generate({
        agentId: WILL,
        activity: 'task',
        taskModel: { provider: 'claude', model: 'x:1' },
        messages: [],
      })
      .catch((error: unknown) => error);
    expect(none).toMatchObject({ problem: 'model_missing' });
    expect((none as AiError).origin).toBeUndefined();
  });
});

describe('the routes', () => {
  let office: Awaited<ReturnType<typeof startTestOffice>>;
  let headers: Record<string, string>;
  beforeEach(async () => {
    office = await startTestOffice({ ai: createAi(SETTINGS) });
    headers = await office.setUp();
  });
  afterEach(() => office.stop());

  const call = (
    method: string,
    path: string,
    body?: unknown,
    own: Record<string, string> = headers,
  ) =>
    fetch(office.baseUrl + path, {
      method,
      headers: { origin: ORIGIN, 'content-type': 'application/json', ...own },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });

  it('need a session, and a CSRF token for every change', async () => {
    const cookie = { cookie: headers.cookie! };
    for (const [method, path] of [
      ['GET', AI_SETTINGS_PATH],
      ['GET', `${AGENTS_PATH}/${WILL}/versions`],
    ] as const) {
      await expectError(
        await call(method, path, undefined, {}),
        401,
        'not_authenticated',
      );
    }
    for (const [method, path] of [
      ['PUT', AI_SETTINGS_PATH],
      ['POST', `${AGENTS_PATH}/${WILL}/restore`],
    ] as const) {
      await expectError(
        await call(method, path, {}, {}),
        401,
        'not_authenticated',
      );
      await expectError(
        await call(method, path, {}, cookie),
        403,
        'csrf_failed',
      );
      await expectError(await call(method, path, {}), 400, 'invalid_request');
    }
  });

  it('show and change the choice', async () => {
    const seen: unknown = await (await call('GET', AI_SETTINGS_PATH)).json();
    if (!isAiSettingsView(seen)) throw new Error('Not a view');
    const { version } = seen;
    const response = await call('PUT', AI_SETTINGS_PATH, {
      version,
      defaultModel: TWO,
    });
    expect(await response.json()).toMatchObject({ defaultModel: TWO });
    await expectError(
      await call('PUT', AI_SETTINGS_PATH, { version, defaultModel: ONE }),
      409,
      'outdated',
    );
  });

  it('take a model for one task, if it is there', async () => {
    const task = {
      id: '00000000-0000-4000-8000-000000000001',
      title: 'Synthetic task',
      description: '',
      assigneeId: WILL,
      priority: 'low',
      dueAt: null,
      language: 'en-GB',
      start: false,
    };
    await expectError(
      await call('POST', TASKS_PATH, {
        ...task,
        model: { ...TWO, model: 'x' },
      }),
      409,
      'model_unavailable',
    );
    const added: unknown = await (
      await call('POST', TASKS_PATH, { ...task, model: TWO })
    ).json();
    expect(isTask(added)).toBe(true);
    expect(added).toMatchObject({ model: TWO });
    const path = `${TASKS_PATH}/${task.id}`;
    const without: unknown = await (
      await call('PATCH', path, { version: 1, model: null })
    ).json();
    expect(without).not.toHaveProperty('model');
    await expectError(
      await call('PATCH', path, {
        version: 2,
        model: { provider: 'claude', model: 'x:1' },
      }),
      409,
      'model_unavailable',
    );
  });
});
