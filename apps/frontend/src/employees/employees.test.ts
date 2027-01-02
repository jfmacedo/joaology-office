import type {
  AgentProfile,
  AiSettingsView,
  PermissionChoice,
  ProfileVersion,
} from '@office/shared';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { TeamPage } from '../pages/TeamPage.tsx';
import { EmployeeProfile } from '../people/EmployeeProfile.tsx';
import {
  changeAiSettings,
  changePermissions,
  changeProfile,
  loadAiSettings,
  restoreProfile,
} from '../services/employees.ts';
import { createEmployeeStore, employeeStore } from './employeeStore.ts';
import { ModelFields, OfficeModelFields, usualFor } from './ModelForm.tsx';
import { increasesIn, levelsFor, PermissionFields } from './PermissionForm.tsx';
import { lineProblem, linesOf, ProfileFields } from './ProfileForm.tsx';

const WILL = 'agent-02';
const profile = (change: Partial<AgentProfile> = {}): AgentProfile => ({
  kind: 'agent',
  id: WILL,
  displayName: 'Will',
  role: 'Financial Analyst',
  departmentId: 'finance',
  workstationId: 'finance-1',
  avatarId: 'will',
  active: true,
  version: 2,
  personality: 'calm',
  responsibilities: ['Count synthetic coins'],
  responsibilitiesPt: ['Contar moedas sintéticas'],
  preferredLanguage: 'auto',
  ...change,
});
const reply = (body: unknown, status = 200) => {
  const fetched = vi.fn<
    (path: string, init?: RequestInit) => Promise<Response>
  >(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
  vi.stubGlobal('fetch', fetched);
  return fetched;
};
const show = (element: ReactElement, locale: Locale = 'en-GB') =>
  renderToStaticMarkup(
    createElement(I18nContext, { value: I18N[locale] }, element),
  );
const nothing = () => {};
const SAVING = {
  busy: false,
  failure: undefined,
  saved: false,
  touch: nothing,
  save: () => Promise.resolve(),
};

afterEach(() => {
  vi.unstubAllGlobals();
  employeeStore.reset();
});

describe('stored profiles', () => {
  const panel = (locale: Locale) =>
    show(
      createElement(EmployeeProfile, {
        selectedId: WILL,
        followed: false,
        onFollow: nothing,
      }),
      locale,
    );

  it('are what the profile and the team page show, in each language', async () => {
    reply({ agents: [profile()] });
    await employeeStore.load();
    for (const look of [
      panel,
      (locale: Locale) => show(createElement(TeamPage), locale),
    ]) {
      expect(look('en-GB')).toContain('Count synthetic coins');
      expect(look('pt-BR')).toContain('Contar moedas sintéticas');
      expect(look('pt-BR')).not.toContain('Count synthetic coins');
    }
  });

  it('are shown in the other language if one is missing', async () => {
    reply({ agents: [profile({ responsibilitiesPt: [] })] });
    await employeeStore.load();
    expect(panel('pt-BR')).toContain('Count synthetic coins');
  });

  it('stay as they were without a valid answer', async () => {
    const store = createEmployeeStore();
    reply({ agents: [profile()] });
    await store.load();
    reply({ agents: [{ id: WILL }] });
    await store.load();
    expect(store.getState()?.get(WILL)?.version).toBe(2);
  });
});

describe('requests', () => {
  it('name the seen version and carry the token', async () => {
    const sent = reply(profile());
    await changeProfile(WILL, { version: 1, personality: 'calm' }, 'token');
    await restoreProfile(WILL, { version: 2, from: 1 }, 'token');
    expect(
      sent.mock.calls.map(([path, init]) => [path, init?.method, init?.body]),
    ).toEqual([
      ['/api/agents/agent-02', 'PATCH', '{"version":1,"personality":"calm"}'],
      ['/api/agents/agent-02/restore', 'POST', '{"version":2,"from":1}'],
    ]);
    for (const [, init] of sent.mock.calls) {
      expect(Object.values(init?.headers ?? {})).toContain('token');
    }
  });

  it.each([
    [401, 'not_authenticated', 'signed_out'],
    [403, 'csrf_failed', 'signed_out'],
    [409, 'outdated', 'outdated'],
    [409, 'model_unavailable', 'model_unavailable'],
    [409, 'not_confirmed', 'not_confirmed'],
    [500, 'internal_error', 'unreachable'],
  ])('explain %i %s', async (status, error, expected) => {
    reply({ error }, status);
    expect(await loadAiSettings()).toBe(expected);
  });

  it('send every permission that stays, and what was confirmed', async () => {
    const sent = reply({});
    await changePermissions(
      { agentId: WILL, version: 3, choices: CHOICES },
      ['file.read finance-documents'],
      'token',
    );
    expect(JSON.parse(sent.mock.calls[0]![1]!.body as string)).toEqual({
      version: 3,
      permissions: {
        'task.create': { finance: 'allowed' },
        'email.send': { 'external-email': 'approval' },
      },
      confirmed: ['file.read finance-documents'],
    });
  });

  it('never take an incomplete answer', async () => {
    reply({ ...VIEW, agents: { [WILL]: { model: 'x' } } });
    expect(
      await changeAiSettings({ version: 'a', defaultModel: ONE }, 'token'),
    ).toBe('unreachable');
  });
});

const CHOICES: PermissionChoice[] = [
  {
    tool: 'task.create',
    scope: 'finance',
    permission: 'allowed',
    most: 'allowed',
    canAdd: true,
  },
  {
    tool: 'file.read',
    scope: 'finance-documents',
    permission: null,
    most: 'allowed',
    canAdd: true,
  },
  {
    tool: 'email.send',
    scope: 'external-email',
    permission: 'approval',
    most: 'approval',
    canAdd: false,
  },
  {
    tool: 'code.edit',
    scope: 'project-code',
    permission: null,
    most: 'allowed',
    canAdd: false,
  },
];

describe('permissions', () => {
  it('can’t be chosen above the limit, or for what doesn’t exist', () => {
    expect(CHOICES.map(levelsFor)).toEqual([
      [null, 'approval', 'allowed'],
      [null, 'approval', 'allowed'],
      [null, 'approval'],
      [null],
    ]);
  });

  it('are an increase if something is new or needs no approval now', () => {
    const [task, file, email, code] = CHOICES as [
      PermissionChoice,
      PermissionChoice,
      PermissionChoice,
      PermissionChoice,
    ];
    const names = (after: PermissionChoice[]) =>
      increasesIn(CHOICES, after).map(({ scope }) => scope);
    expect(names(CHOICES)).toEqual([]);
    expect(names([{ ...task, permission: null }, file, email, code])).toEqual(
      [],
    );
    expect(
      names([
        { ...task, permission: 'approval' },
        { ...file, permission: 'approval' },
        { ...email, permission: 'allowed' },
        code,
      ]),
    ).toEqual(['finance-documents', 'external-email'].map(String));
  });

  it('are shown in words, with what is not built yet', () => {
    const view = {
      agentId: WILL,
      version: 1,
      damaged: false,
      choices: CHOICES,
    };
    const markup = (locale: Locale, damaged = false) =>
      show(
        createElement(PermissionFields, {
          view: { ...view, damaged },
          name: 'Will',
          saving: SAVING,
          onChanged: nothing,
        }),
        locale,
      );
    expect(markup('en-GB')).toContain('Finance documents');
    expect(markup('en-GB')).toContain('can’t do this yet');
    expect(markup('en-GB')).not.toContain('Change code');
    expect(markup('pt-BR')).toContain('Ler arquivos');
    expect(markup('en-GB')).not.toContain('are damaged');
    expect(markup('en-GB', true)).toContain('are damaged');
  });
});

const ONE = { provider: 'local', model: 'small:1b' };
const TWO = { provider: 'local', model: 'large:4b' };
const VIEW: AiSettingsView = {
  version: 'a',
  enabled: true,
  defaultModel: ONE,
  agents: { [WILL]: { model: TWO, activities: { plan: ONE } } },
  providers: [
    {
      id: 'local',
      service: 'Ollama',
      local: true,
      simulated: false,
      models: [{ name: 'small:1b' }],
    },
  ],
};

describe('models', () => {
  const fields = (view: AiSettingsView, locale: Locale = 'en-GB') =>
    show(
      createElement(ModelFields, {
        view,
        agentId: WILL,
        saving: SAVING,
        onChanged: nothing,
      }),
      locale,
    );

  it('keep a chosen one visible that is no longer installed', () => {
    expect(fields(VIEW)).toContain('large:4b (not installed)');
    expect(fields(VIEW, 'pt-BR')).toContain('large:4b (não instalado)');
    expect(fields(VIEW)).toContain('Same as the office (small:1b)');
  });

  it('can’t be changed while the file is damaged, which is said', () => {
    const markup = fields({ ...VIEW, problem: 'damaged' });
    expect(markup).toContain('has a mistake');
    expect(markup.match(/<select[^>]* disabled/g)).toHaveLength(7);
    expect(
      show(
        createElement(OfficeModelFields, {
          view: { ...VIEW, problem: 'changed_outside' },
          saving: SAVING,
          onChanged: nothing,
        }),
      ),
    ).toContain('was edited');
  });

  it('say which one a task would get', () => {
    expect(usualFor(VIEW, WILL, false)).toBe('large:4b');
    expect(usualFor(VIEW, WILL, true)).toBe('small:1b');
    expect(usualFor(VIEW, 'agent-01', false)).toBe('small:1b');
  });
});

describe('profile form', () => {
  const version = (change: Partial<ProfileVersion>): ProfileVersion => ({
    version: 1,
    createdAt: 1_000,
    personality: 'calm',
    responsibilities: ['One'],
    responsibilitiesPt: [],
    preferredLanguage: 'auto',
    ...change,
  });

  it('reads one responsibility from each line', () => {
    expect(linesOf(' One \n\n Two\r\n')).toEqual(['One', 'Two']);
    expect(lineProblem(['One', 'Two'])).toBeUndefined();
    expect(lineProblem(['One', 'One'])).toBe('twice');
    expect(lineProblem(['x'.repeat(121)])).toBe('long');
    expect(lineProblem([...'123456789'])).toBe('many');
    expect(
      lineProblem(['a', 'b', 'c', 'd'].map((one) => one.repeat(110))),
    ).toBe('together');
  });

  it('shows earlier versions as text, and offers to bring them back', () => {
    const latest = version({ version: 3, restoredFrom: 1 });
    const markup = show(
      createElement(ProfileFields, {
        agentId: WILL,
        latest,
        versions: [
          latest,
          version({ version: 2, personality: '<img src=x>' }),
          version({}),
        ],
        saving: SAVING,
        onChanged: nothing,
      }),
    );
    expect(markup).toContain('Version 3 (current)');
    expect(markup).toContain('brought back from version 1');
    expect(markup).not.toContain('<img');
    expect(markup.match(/Bring back: Version/g)).toHaveLength(2);
    // The present one always stays.
    expect(markup.match(/Delete… Version/g)).toHaveLength(2);
    expect(markup).toContain('Delete all earlier versions…');
  });
});
