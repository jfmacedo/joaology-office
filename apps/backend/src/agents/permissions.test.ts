import { randomUUID } from 'node:crypto';
import { FILE_AREAS, INITIAL_TEAM, isPermissionView } from '@office/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAi } from '../ai/ai.ts';
import { AiError } from '../ai/provider.ts';
import { DEFAULT_SETTINGS } from '../ai/settings.ts';
import { createGateway } from '../security/gateway.ts';
import { increasesTo, mostFor } from '../security/grants.ts';
import { INITIAL_POLICY, type Grants } from '../security/policy.ts';
import { FORBIDDEN_TOOLS, TOOLS, type ToolName } from '../security/tools.ts';
import type { Storage } from '../storage/database.ts';
import { profilePlace } from '../storage/migrations.ts';
import { storeGrants } from '../testPermissions.ts';
import {
  TEST_ORIGIN,
  expectError,
  openTestStorage,
  ORIGIN,
  startTestOffice,
} from '../testing.ts';
import { createRoster, readPermissionChange } from './roster.ts';

const [SOPHIE, WILL, JULIA] = INITIAL_TEAM.employees.map(({ id }) => id) as [
  string,
  string,
  string,
];
const NEWCOMER = 'agent-42';

let storage: Storage;
beforeEach(() => {
  storage = openTestStorage();
});
afterEach(() => {
  storage.database.close();
});

const give = (grants: Grants, tool: ToolName, scope: string): Grants => ({
  ...grants,
  [tool]: { ...grants[tool], [scope]: 'allowed' },
});
const change = (agentId: string, permissions: Grants) => {
  const roster = createRoster(storage);
  const { version } = roster.permissionsOf(agentId)!;
  return roster.setPermissions(agentId, {
    version,
    permissions,
    confirmed: increasesTo(roster.grantsOf(agentId), permissions),
  });
};
const sql = (text: string) => {
  storage.database.exec(text);
};
/** Somebody whom this version of the office has never heard of. */
const recruit = () => {
  createRoster(storage);
  sql(`
    INSERT INTO agents SELECT '${NEWCOMER}', 'Newcomer', role, department_id,
      'spare-1', 'spare', 1, 1 FROM agents WHERE id = '${WILL}';
  `);
  const seal = (column: 'personality' | 'responsibilities', text: string) =>
    storage.cipher.seal(profilePlace(NEWCOMER, 1, column), text);
  storage.database
    .prepare(
      `INSERT INTO agent_profiles (agent_id, version, personality,
         responsibilities, preferred_language, teaches, created_at)
       VALUES (?, 1, ?, ?, 'auto', '[]', 1)`,
    )
    .run(
      NEWCOMER,
      seal('personality', 'Calm'),
      seal('responsibilities', '["Tests"]'),
    );
};

describe('the permissions of the first start', () => {
  it('are the approved ones, and never come back by themselves', () => {
    const roster = createRoster(storage);
    for (const [id, grants] of INITIAL_POLICY) {
      expect(roster.grantsOf(id)).toEqual(grants);
      expect(roster.permissionsOf(id)).toMatchObject({
        version: 1,
        damaged: false,
      });
    }
    expect(change(WILL, {})).toMatchObject({ version: 2 });
    expect(createRoster(storage).grantsOf(WILL)).toEqual({});
  });

  it('are nothing for an employee who is added later', () => {
    createRoster(storage);
    // A later version of the office brings one that this database lacks.
    sql(`
      PRAGMA foreign_keys = OFF;
      DELETE FROM current_permissions WHERE agent_id = '${JULIA}';
      DELETE FROM permission_sets WHERE agent_id = '${JULIA}';
      DELETE FROM agent_profiles WHERE agent_id = '${JULIA}';
      DELETE FROM agents WHERE id = '${JULIA}';
      PRAGMA foreign_keys = ON;
    `);
    const roster = createRoster(storage);
    expect(roster.permissionsOf(JULIA)).toMatchObject({
      version: 1,
      damaged: false,
    });
    expect(roster.grantsOf(JULIA)).toEqual({});
    expect(roster.grantsOf(WILL)).toEqual(INITIAL_POLICY.get(WILL));
  });

  it('are nothing for somebody new, until the CEO gives some', () => {
    recruit();
    const roster = createRoster(storage);
    const gateway = createGateway({
      team: roster.team,
      policy: { get: roster.grantsOf },
    });
    const give = () =>
      gateway.decide(
        { agentId: NEWCOMER, taskId: 'task-1' },
        JSON.stringify({
          tool: 'task.create',
          parameters: {
            departmentId: 'finance',
            assigneeId: WILL,
            title: 'x',
            description: '',
          },
        }),
      ).outcome;
    expect(roster.grantsOf(NEWCOMER)).toEqual({});
    expect(give()).toBe('denied');
    const { version } = roster.permissionsOf(NEWCOMER)!;
    expect(
      roster.setPermissions(NEWCOMER, {
        version,
        permissions: { 'task.create': { finance: 'allowed' } },
        confirmed: ['task.create finance'],
      }),
    ).toMatchObject({ damaged: false });
    expect(give()).toBe('allowed');
  });
});

describe('a change by the CEO', () => {
  it('counts at once, and is kept as a new version', () => {
    const roster = createRoster(storage);
    const listener = vi.fn();
    roster.onPermissionsChange(listener);
    const gateway = createGateway({
      policy: { get: roster.grantsOf },
      enabledTools: new Set(['file.read'] as const),
    });
    const decide = () =>
      gateway.decide(
        { agentId: WILL, taskId: 'task-1' },
        JSON.stringify({
          tool: 'file.read',
          parameters: { area: 'finance-documents', path: 'a.csv' },
        }),
      ).outcome;
    expect(decide()).toBe('allowed');
    const before = roster.grantsOf(WILL);
    const less = { 'file.read': { 'finance-documents': 'approval' } } as const;
    expect(
      roster.setPermissions(WILL, { version: 1, permissions: less }),
    ).toMatchObject({ version: 2 });
    expect(decide()).toBe('approval_required');
    roster.setPermissions(WILL, { version: 2, permissions: {} });
    expect(decide()).toBe('denied');
    roster.setPermissions(WILL, {
      version: 3,
      permissions: { 'file.read': before['file.read']! },
      confirmed: Object.keys(before['file.read']!).map(
        (scope) => `file.read ${scope}`,
      ),
    });
    expect(decide()).toBe('allowed');
    expect(listener).toHaveBeenCalledTimes(3);
    expect(
      storage.database
        .prepare(
          `SELECT version, origin FROM permission_sets WHERE agent_id = ?
           ORDER BY version`,
        )
        .all(WILL),
    ).toEqual([
      { version: 1, origin: 'initial' },
      { version: 2, origin: 'ceo' },
      { version: 3, origin: 'ceo' },
      { version: 4, origin: 'ceo' },
    ]);
    // The others keep theirs.
    expect(roster.grantsOf(SOPHIE)).toEqual(INITIAL_POLICY.get(SOPHIE));
  });

  it('needs the version that the CEO has seen', () => {
    const roster = createRoster(storage);
    const permissions = roster.grantsOf(WILL);
    expect(roster.setPermissions(WILL, { version: 1, permissions })).toEqual(
      roster.permissionsOf(WILL),
    );
    expect(roster.permissionsOf(WILL)?.version).toBe(1);
    roster.setPermissions(WILL, { version: 1, permissions: {} });
    expect(roster.setPermissions(WILL, { version: 1, permissions })).toBe(
      'outdated',
    );
    expect(roster.setPermissions('nobody', { version: 0, permissions })).toBe(
      'not_found',
    );
  });

  it('can give work and files, but never beyond the limits', () => {
    const all = Object.keys(TOOLS) as ToolName[];
    const scopes = [
      ...FILE_AREAS,
      ...INITIAL_TEAM.departments.map(({ id }) => id),
      'public-web',
      'external-email',
      'unknown',
    ];
    for (const { id } of INITIAL_TEAM.employees) {
      for (const tool of all) {
        for (const scope of scopes) {
          const roster = createRoster(storage);
          const before = roster.grantsOf(id);
          if (before[tool]?.[scope] === 'allowed') continue;
          const isDepartment = INITIAL_TEAM.departments.some(
            (one) => one.id === scope,
          );
          const isArea =
            scope !== 'ceo-private' &&
            FILE_AREAS.some((area) => area === scope);
          const possible =
            tool === 'task.create'
              ? isDepartment
              : tool === 'file.read' && isArea;
          const result = change(id, give(before, tool, scope));
          const what = `${id} ${tool} ${scope}`;
          if (possible) expect(result, what).toBeTypeOf('object');
          else {
            expect(result, what).toBe('not_available');
            expect(createRoster(storage).grantsOf(id), what).toEqual(before);
          }
        }
      }
    }
  }, 60_000);

  it('need a confirmation that names exactly what is added', () => {
    const roster = createRoster(storage);
    const before = roster.grantsOf(WILL);
    const more = give(
      give(before, 'task.create', 'education'),
      'file.read',
      'academic-documents',
    );
    const both = ['task.create education', 'file.read academic-documents'];
    for (const confirmed of [
      undefined,
      [],
      both.slice(1),
      [...both, 'file.read ceo-private'],
      [...both, both[0]!],
      ['all', 'of it'],
    ]) {
      const change = { version: 1, permissions: more };
      expect(
        roster.setPermissions(WILL, {
          ...change,
          ...(confirmed && { confirmed }),
        }),
      ).toBe('not_confirmed');
    }
    expect(roster.grantsOf(WILL)).toEqual(before);
    expect(
      roster.setPermissions(WILL, {
        version: 1,
        permissions: more,
        confirmed: both.toReversed(),
      }),
    ).toMatchObject({ version: 2 });
    // Less needs none, and a confirmation for nothing is a mistake.
    expect(
      roster.setPermissions(WILL, {
        version: 2,
        permissions: before,
        confirmed: both,
      }),
    ).toBe('not_confirmed');
    expect(
      roster.setPermissions(WILL, { version: 2, permissions: before }),
    ).toMatchObject({ version: 3 });
    // A single use counts as less than always.
    const once = { 'file.read': { 'finance-documents': 'approval' } } as const;
    expect(
      roster.setPermissions(WILL, { version: 3, permissions: once }),
    ).toMatchObject({ version: 4 });
    const always = { 'file.read': { 'finance-documents': 'allowed' } } as const;
    expect(
      roster.setPermissions(WILL, { version: 4, permissions: always }),
    ).toBe('not_confirmed');
  });

  it('can take away what does not exist yet, but not give it back', () => {
    const before = createRoster(storage).grantsOf('agent-05');
    const { 'web.research': web, ...rest } = before;
    expect(web).toBeDefined();
    expect(change('agent-05', rest)).toBeTypeOf('object');
    expect(change('agent-05', before)).toBe('not_available');
    const view = createRoster(storage).permissionsOf('agent-05')!;
    expect(
      view.choices.find(({ tool }) => tool === 'web.research'),
    ).toMatchObject({ permission: null, canAdd: false });
  });

  it('never knows a forbidden tool', () => {
    for (const tool of [...FORBIDDEN_TOOLS, 'constructor', '__proto__', '']) {
      const text = `{"version":1,"permissions":{${JSON.stringify(tool)}:{"own-workspace":"allowed"}}}`;
      expect(readPermissionChange(JSON.parse(text)), tool).toBeUndefined();
    }
    expect(mostFor('file.read', 'ceo-private')).toBeUndefined();
    expect(mostFor('file.read', 'constructor')).toBeUndefined();
    expect(mostFor('email.send', 'external-email')).toBe('approval');
  });

  it.each([
    null,
    [],
    {},
    { version: 1 },
    { version: '1', permissions: {} },
    { version: 1.5, permissions: {} },
    { version: 1, permissions: [] },
    { version: 1, permissions: {}, role: 'ceo' },
    { version: 1, permissions: { 'file.read': 'allowed' } },
    { version: 1, permissions: { 'file.read': { 'own-workspace': true } } },
    { version: 1, permissions: { 'file.read': { '*': 'allowed' } } },
    { version: 1, permissions: { 'file.read': { '../x': 'allowed' } } },
  ])('refuses %j', (value) => {
    expect(readPermissionChange(value)).toBeUndefined();
  });
});

describe('permissions that somebody has changed in the database', () => {
  const copy = (from: string, to: string, table: string) =>
    `DELETE FROM ${table} WHERE agent_id = '${to}';
     INSERT INTO ${table} SELECT '${to}', ${
       table === 'permission_sets'
         ? 'version, origin, content, created_at'
         : 'version'
     } FROM ${table} WHERE agent_id = '${from}';`;

  it.each([
    [
      'changed',
      `UPDATE permission_sets SET content = randomblob(80) WHERE agent_id = '${WILL}'`,
    ],
    ['swapped', copy(SOPHIE, WILL, 'permission_sets')],
    [
      'swapped with everything',
      copy(SOPHIE, WILL, 'permission_sets') +
        copy(SOPHIE, WILL, 'current_permissions'),
    ],
    ['removed', `DELETE FROM permission_sets WHERE agent_id = '${WILL}'`],
    [
      'without a present version',
      `DELETE FROM current_permissions WHERE agent_id = '${WILL}'`,
    ],
    [
      'said to come from elsewhere',
      `UPDATE permission_sets SET origin = 'ceo' WHERE agent_id = '${WILL}'`,
    ],
    [
      'numbered anew',
      `UPDATE permission_sets SET version = 7 WHERE agent_id = '${WILL}'`,
    ],
  ])('are none at all if they were %s', (_name, text) => {
    createRoster(storage);
    sql(text);
    const onProblem = vi.fn();
    // The office still starts, and only this employee can do nothing.
    const roster = createRoster(storage, { onProblem });
    expect(roster.grantsOf(WILL)).toEqual({});
    expect(roster.grantsOf(WILL)).toEqual({});
    expect(onProblem).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining(WILL),
    );
    expect(roster.grantsOf(JULIA)).toEqual(INITIAL_POLICY.get(JULIA));
    const { version, damaged, choices } = roster.permissionsOf(WILL)!;
    expect(damaged).toBe(true);
    expect(choices.every(({ permission }) => permission === null)).toBe(true);
    // Only the CEO can set them again.
    expect(
      roster.setPermissions(WILL, {
        version,
        permissions: { 'task.create': { finance: 'allowed' } },
        confirmed: ['task.create finance'],
      }),
    ).toMatchObject({ version: version + 1, damaged: false });
    expect(roster.grantsOf(WILL)).toEqual({
      'task.create': { finance: 'allowed' },
    });
  });

  it('are none if an earlier set was brought back', () => {
    createRoster(storage);
    change(WILL, {});
    sql(
      `DELETE FROM permission_sets WHERE agent_id = '${WILL}' AND version = 2`,
    );
    expect(createRoster(storage).permissionsOf(WILL)).toMatchObject({
      version: 1,
      damaged: true,
    });
    expect(createRoster(storage).grantsOf(WILL)).toEqual({});
  });

  it('never count beyond the limits, even if they are sealed', () => {
    createRoster(storage);
    storeGrants(storage, WILL, () => ({
      'file.read': { 'ceo-private': 'allowed', 'own-workspace': 'allowed' },
      'email.send': { 'external-email': 'allowed' },
    }));
    const onProblem = vi.fn();
    const roster = createRoster(storage, { onProblem });
    expect(roster.grantsOf(WILL)).toEqual({
      'file.read': { 'own-workspace': 'allowed' },
      'email.send': { 'external-email': 'approval' },
    });
    expect(onProblem).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('2 stored permissions'),
    );
  });
});

describe('a change in the running office', () => {
  it.each(['permission', 'memory'])(
    'stops the work that depends on it at once: %s',
    async (what) => {
      let asked = 0;
      const real = createAi({
        ...DEFAULT_SETTINGS,
        enabled: false,
      });
      const office = await startTestOffice({
        ai: {
          ...real,
          // A model that only ends when it is stopped.
          generate: (job) =>
            new Promise((_resolve, reject) => {
              job.onStart?.(TEST_ORIGIN);
              asked++;
              job.signal?.addEventListener('abort', () => {
                reject(new AiError('cancelled'));
              });
            }),
        },
      });
      try {
        const headers = await office.setUp();
        const call = async (method: string, path: string, body: unknown) => {
          const response = await fetch(office.baseUrl + path, {
            method,
            headers: {
              origin: ORIGIN,
              'content-type': 'application/json',
              ...headers,
            },
            body: JSON.stringify(body),
          });
          expect(response.ok, `${method} ${path}`).toBe(true);
        };
        const memory = randomUUID();
        await call('POST', '/api/memories', {
          id: memory,
          kind: 'fact',
          text: 'The budget is 900 euros',
          audience: { type: 'everyone' },
        });
        const id = randomUUID();
        await call('POST', '/api/tasks', {
          id,
          title: 'Budget',
          description: 'For a trip',
          assigneeId: SOPHIE,
          priority: 'medium',
          dueAt: null,
          language: 'en-GB',
          start: true,
          coordinate: what === 'permission',
        });
        const task = () =>
          office.database
            .prepare('SELECT status, problem FROM tasks WHERE id = ?')
            .get(id);
        await vi.waitFor(() => {
          expect(asked).toBe(1);
        }, 10_000);
        expect(task()?.status).toBe('running');
        if (what === 'permission') {
          await call('PUT', `/api/agents/${SOPHIE}/permissions`, {
            version: 1,
            permissions: {},
          });
        } else {
          await call('PATCH', `/api/memories/${memory}`, {
            version: 1,
            kind: 'fact',
            text: 'The budget is 900 euros',
            audience: { type: 'private', agentId: WILL },
          });
        }
        expect(task()).toEqual({
          status: 'waiting_input',
          problem: what === 'permission' ? 'not_allowed' : 'memory_revoked',
        });
      } finally {
        await office.stop();
      }
    },
  );
});

describe('permissions in the API', () => {
  let office: Awaited<ReturnType<typeof startTestOffice>>;
  beforeEach(async () => {
    office = await startTestOffice();
  });
  afterEach(() => office.stop());

  const url = (id = WILL) => `${office.baseUrl}/api/agents/${id}/permissions`;
  const put = (body: unknown, headers = {}, id = WILL) =>
    fetch(url(id), {
      method: 'PUT',
      headers: {
        origin: ORIGIN,
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
    });
  const nothing = { version: 1, permissions: {} };

  it('are shown to and changed by the signed-in CEO only', async () => {
    const headers = await office.setUp();
    const { cookie } = headers;
    await expectError(await fetch(url()), 401, 'not_authenticated');
    await expectError(await put(nothing), 401, 'not_authenticated');
    await expectError(await put(nothing, { cookie }), 403, 'csrf_failed');
    await expectError(
      await put(nothing, { ...headers, origin: 'http://127.0.0.1:9999' }),
      403,
      'forbidden_origin',
    );
    expect(office.roster.grantsOf(WILL)).toEqual(INITIAL_POLICY.get(WILL));

    const shown: unknown = await (await fetch(url(), { headers })).json();
    expect(isPermissionView(shown)).toBe(true);
    expect((await put(nothing, headers)).status).toBe(200);
    expect(office.roster.grantsOf(WILL)).toEqual({});
  });

  it('refuse everything else', async () => {
    const headers = await office.setUp();
    await expectError(
      await put({ ...nothing, approved: true }, headers),
      400,
      'invalid_request',
    );
    await expectError(await put(nothing, headers, 'ceo'), 404, 'not_found');
    await expectError(
      await put({ ...nothing, version: 2 }, headers),
      409,
      'outdated',
    );
    const mail = { 'email.send': { 'external-email': 'approval' } };
    const response = await put({ version: 1, permissions: mail }, headers);
    expect(response.ok).toBe(false);
    expect(await response.json()).toMatchObject({ error: 'not_available' });
    expect(office.roster.grantsOf(WILL)).toEqual(INITIAL_POLICY.get(WILL));
  });
});
