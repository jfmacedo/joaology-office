import { existsSync, readFileSync } from 'node:fs';
import { INITIAL_TEAM } from '@office/shared';
import { readLocalUrl } from './localUrl.ts';

export type ProviderSettings =
  | { type: 'ollama'; url: string }
  /** Labelled, invented answers for tests. */
  | { type: 'mock'; parallel?: number };

export interface ModelSettings {
  /** One of the providers below. */
  provider: string;
  /** The provider's own name for the model. */
  name: string;
}

/** Which AI the office uses. Separate from the agents and their profiles. */
export interface AiSettings {
  enabled: boolean;
  providers: Readonly<Record<string, ProviderSettings>>;
  models: Readonly<Record<string, ModelSettings>>;
  defaultModel: string;
  /** Agents that use another model than the default one. */
  agents: Readonly<Record<string, string>>;
}

/** One shared local model for all seven employees. */
export const DEFAULT_SETTINGS: AiSettings = {
  enabled: true,
  providers: { local: { type: 'ollama', url: 'http://127.0.0.1:11434' } },
  models: { standard: { provider: 'local', name: 'qwen3:4b-instruct' } },
  defaultModel: 'standard',
  agents: {},
};

/** So that a mistake cannot send any number of requests at once. */
const MOST_PARALLEL = 4;

const ID = /^[a-z][a-z0-9-]{0,39}$/;
/** Such as qwen3:4b-instruct. The tag makes the choice exact. */
const MODEL_NAME = /^[\w.-]+(\/[\w.-]+)*:[\w.-]+$/;
const CLOUD_TAG = /[:-]cloud$/i;

function check(valid: boolean, problem: string): asserts valid {
  if (!valid) throw new Error(`AI settings: ${problem}`);
}

/** An object with only these keys. Anything else could be a secret. */
function readObject(
  value: unknown,
  place: string,
  keys?: readonly string[],
): Record<string, unknown> {
  check(
    typeof value === 'object' && value !== null && !Array.isArray(value),
    `${place} must be an object`,
  );
  for (const key of Object.keys(value)) {
    // The key itself is not repeated, in case it is something private.
    check(keys ? keys.includes(key) : ID.test(key), `unknown key in ${place}`);
  }
  return value as Record<string, unknown>;
}

function readEntries<T>(
  value: unknown,
  place: string,
  read: (entry: unknown, place: string) => T,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(readObject(value, place)).map(([id, entry]) => [
      id,
      read(entry, `${place}.${id}`),
    ]),
  );
}

function readProvider(value: unknown, place: string): ProviderSettings {
  const { type, url, parallel } = readObject(value, place, [
    'type',
    'url',
    'parallel',
  ]);
  if (type === 'mock') {
    check(url === undefined, `${place} needs no url`);
    if (parallel === undefined) return { type };
    check(
      typeof parallel === 'number' &&
        Number.isInteger(parallel) &&
        parallel >= 1 &&
        parallel <= MOST_PARALLEL,
      `${place}.parallel must be a whole number from 1 to ${String(MOST_PARALLEL)}`,
    );
    return { type, parallel };
  }
  // Cloud services have no adapter, so they cannot be switched on here.
  check(type === 'ollama', `${place}.type must be "ollama" or "mock"`);
  check(typeof url === 'string', `${place}.url is missing`);
  check(
    parallel === undefined || parallel === 1,
    `${place} runs on this computer, so one answer at a time`,
  );
  return { type, url: readLocalUrl(url).origin };
}

function readModel(value: unknown, place: string): ModelSettings {
  const { provider, name } = readObject(value, place, ['provider', 'name']);
  check(typeof provider === 'string', `${place}.provider is missing`);
  check(
    typeof name === 'string' && name.length <= 200 && MODEL_NAME.test(name),
    `${place}.name must be a model with its tag, such as qwen3:4b-instruct`,
  );
  check(!CLOUD_TAG.test(name), `${place} runs in the cloud`);
  return { provider, name };
}

/** Checks everything. Missing parts keep their default. */
export function readSettings(value: unknown): AiSettings {
  const given = {
    ...DEFAULT_SETTINGS,
    ...readObject(value, 'the file', Object.keys(DEFAULT_SETTINGS)),
  } as Record<keyof AiSettings, unknown>;
  const { enabled, defaultModel } = given;
  check(typeof enabled === 'boolean', 'enabled must be true or false');
  const providers = readEntries(given.providers, 'providers', readProvider);
  const models = readEntries(given.models, 'models', readModel);
  for (const [id, { provider }] of Object.entries(models)) {
    check(
      Object.hasOwn(providers, provider),
      `models.${id} has an unknown provider`,
    );
  }
  const readModelId = (id: unknown, place: string) => {
    check(
      typeof id === 'string' && Object.hasOwn(models, id),
      `${place} is not one of the models`,
    );
    return id;
  };
  const agents = readEntries(given.agents, 'agents', readModelId);
  for (const id of Object.keys(agents)) {
    check(
      INITIAL_TEAM.employees.some((employee) => employee.id === id),
      `agents.${id} is not an employee`,
    );
  }
  return {
    enabled,
    providers,
    models,
    defaultModel: readModelId(defaultModel, 'defaultModel'),
    agents,
  };
}

/** Without a file, the default settings apply. */
export function loadSettings(file: string): AiSettings {
  if (!existsSync(file)) return DEFAULT_SETTINGS;
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new Error('AI settings: the file is not valid JSON');
  }
  return readSettings(value);
}
