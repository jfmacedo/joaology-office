import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INITIAL_TEAM } from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { aiSettingsFile } from '../storage/dataDirectory.ts';
import { chooseModel } from './ai.ts';
import { readLocalUrl } from './localUrl.ts';
import { DEFAULT_SETTINGS, readSettings } from './settings.ts';
import { loadSettings } from './settingsFile.ts';

describe('address of the local AI', () => {
  it.each(['http://127.0.0.1:11434', 'http://127.0.0.1:1/', 'http://[::1]:5'])(
    'accepts %s',
    (address) => {
      expect(readLocalUrl(address).href).toContain('http://');
    },
  );

  it.each([
    '',
    'not an address',
    'https://api.example.com',
    'https://127.0.0.1:11434',
    'file:///etc/passwd',
    'http://localhost:11434',
    'http://0.0.0.0:11434',
    'http://192.168.1.2:11434',
    'http://127.0.0.1.example.com:11434',
    'http://127.0.0.1@example.com',
    'http://user:secret@127.0.0.1:11434',
    'http://127.0.0.1:11434/api',
    'http://127.0.0.1:11434?x=1',
    'http://127.0.0.1:11434#x',
    'http://[::ffff:192.168.1.2]:11434',
  ])('refuses "%s"', (address) => {
    expect(() => readLocalUrl(address)).toThrow('must be on this computer');
  });
});

describe('AI settings', () => {
  it('give all seven employees the same local model', () => {
    const settings = readSettings({});
    expect(settings).toEqual(DEFAULT_SETTINGS);
    const names = INITIAL_TEAM.employees.map(
      ({ id }) => chooseModel(settings, { agentId: id, activity: 'task' }).name,
    );
    expect(names).toEqual(Array(7).fill('qwen3:4b-instruct'));
  });

  const provider = (value: unknown) => ({ providers: { local: value } });
  const model = (name: unknown) => ({
    models: { standard: { provider: 'local', name } },
  });

  it.each<[string, unknown, string]>([
    ['a list', [], 'must be an object'],
    ['enabled as text', { enabled: 'no' }, 'enabled'],
    ['an unknown key', { apiKey: 'secret' }, 'unknown key in the file'],
    [
      'a key for a provider',
      provider({
        type: 'ollama',
        url: 'http://127.0.0.1:1',
        apiKey: 'secret',
      }),
      'unknown key in providers.local',
    ],
    ['a cloud provider', provider({ type: 'openai' }), 'must be "ollama"'],
    [
      'a remote address',
      provider({ type: 'ollama', url: 'https://example.com' }),
      'must be on this computer',
    ],
    [
      'several local answers at once',
      provider({
        type: 'ollama',
        url: 'http://127.0.0.1:11434',
        parallel: 2,
      }),
      'one answer at a time',
    ],
    ['no answers at all', provider({ type: 'mock', parallel: 0 }), 'from 1'],
    ['too many answers', provider({ type: 'mock', parallel: 99 }), 'to 4'],
    ['a mock with an address', provider({ type: 'mock', url: 'x' }), 'no url'],
    ['a cloud model', model('gpt-oss:120b-cloud'), 'runs in the cloud'],
    ['a cloud tag', model('big-model:cloud'), 'runs in the cloud'],
    ['a model without tag', model('qwen3'), 'with its tag'],
    ['an unknown provider', { providers: {} }, 'unknown provider'],
    ['an unknown default', { defaultModel: 'other' }, 'defaultModel'],
    ['an unknown model', { agents: { 'agent-01': 'x' } }, 'agents.agent-01'],
    [
      'an unknown employee',
      { agents: { 'agent-06': 'standard' } },
      'not an employee',
    ],
  ])('refuse %s', (_name, value, problem) => {
    expect(() => readSettings(value)).toThrow(problem);
    expect(() => readSettings(value)).not.toThrow('secret');
  });
});

describe('file with the AI settings', () => {
  let folder: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'office-test-'));
  });
  afterEach(() => {
    rmSync(folder, { recursive: true });
  });

  it('is optional, private and checked', () => {
    const file = aiSettingsFile(folder);
    expect(loadSettings(file)).toBe(DEFAULT_SETTINGS);
    writeFileSync(file, '{ "enabled": false }');
    expect(loadSettings(file).enabled).toBe(false);
    writeFileSync(file, '{ "enabled": ');
    expect(() => loadSettings(file)).toThrow('not valid JSON');
    expect(() => aiSettingsFile(import.meta.dirname)).toThrow('source tree');
  });
});
