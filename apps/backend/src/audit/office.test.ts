// What the running office writes into its audit log. Synthetic data only.
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  AGENTS_PATH,
  APPROVALS_PATH,
  CSRF_HEADER,
  EVENTS_PATH,
  LOGIN_PATH,
  LOGOUT_PATH,
  PASSWORD_PATH,
  PAUSE_PATH,
  RESUME_PATH,
  SETUP_PATH,
} from '@office/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { openOffice, settle, WILL } from '../testMission.ts';
import { forbid, storeGrants } from '../testPermissions.ts';
import { credentials, ORIGIN, PASSWORD, startTestOffice } from '../testing.ts';
import { AUDIT_EVENTS } from './events.ts';

// Each password takes a moment to check.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 20_000 });

type Office = Awaited<ReturnType<typeof startTestOffice>>;
let office: Office;
let session: Awaited<ReturnType<Office['setUp']>>;
beforeEach(async () => {
  office = await startTestOffice();
  session = await office.setUp();
});
afterEach(async () => {
  await office.stop();
});

const send = (path: string, body: unknown = {}, method = 'POST') =>
  fetch(office.baseUrl + path, {
    method,
    headers: { origin: ORIGIN, 'content-type': 'application/json', ...session },
    body: JSON.stringify(body),
  });
/** After the start of the log and the first password. */
const recorded = () =>
  office.audit
    .entries()
    .slice(2)
    .map(({ event }) => event);
const breakLog = () => {
  office.database.exec(
    `CREATE TEMP TRIGGER full BEFORE INSERT ON main.audit_events
     BEGIN SELECT RAISE(ABORT, 'full'); END`,
  );
};
const permissionsOf = async (agentId: string) =>
  (await (
    await fetch(`${office.baseUrl}${AGENTS_PATH}/${agentId}/permissions`, {
      headers: session,
    })
  ).json()) as { version: number };

describe('the CEO', () => {
  it('leaves entries by signing in and out, without what was typed', async () => {
    const wrong = ['synthetic', 'hunter2', 'phrase'].join('-');
    await send(LOGOUT_PATH);
    await send(LOGIN_PATH, { password: wrong });
    await send(LOGIN_PATH, { password: wrong });
    session = await credentials(await send(LOGIN_PATH, { password: PASSWORD }));
    await send(PASSWORD_PATH, { password: wrong, newPassword: `${wrong}2` });
    const changed = await send(PASSWORD_PATH, {
      password: PASSWORD,
      newPassword: `${PASSWORD} 2`,
    });
    session = await credentials(changed);
    const reason = 'invalid_password';
    expect(recorded()).toEqual([
      { type: 'signed-out' },
      { type: 'sign-in-refused', reason },
      { type: 'sign-in-refused', reason, count: 1 },
      { type: 'signed-in' },
      { type: 'password-refused', reason },
      { type: 'password-changed' },
    ]);
    const all = JSON.stringify(office.audit.entries());
    for (const secret of [wrong, PASSWORD, office.codes[0]!]) {
      expect(all).not.toContain(secret);
    }
  });

  it('leaves entries by pausing, and by changing employees and models', async () => {
    await send(PAUSE_PATH);
    const control = office.audit.entries().at(-1)?.event;
    expect(control).toEqual({ type: 'office-paused' });
    await send(
      `${AGENTS_PATH}/${WILL}`,
      { version: 1, personality: 'Synthetic words' },
      'PATCH',
    );
    await send(`${AGENTS_PATH}/${WILL}/restore`, { version: 2, from: 1 });
    expect(recorded().slice(1)).toEqual([
      { type: 'profile-changed', agentId: WILL, version: 2 },
      { type: 'profile-changed', agentId: WILL, version: 3, restoredFrom: 1 },
    ]);
    expect(JSON.stringify(recorded())).not.toContain('Synthetic words');
    expect((await send(RESUME_PATH, { id: randomUUID() })).status).toBe(409);
    expect(recorded()).toHaveLength(3);
  });

  it('leaves entries by changing permissions, and by what is refused', async () => {
    const { version } = await permissionsOf(WILL);
    const path = `${AGENTS_PATH}/${WILL}/permissions`;
    const more = {
      'file.read': {
        'finance-documents': 'allowed',
        'approved-summaries': 'allowed',
        'research-documents': 'allowed',
      },
    };
    // More than before, without confirming it.
    await send(path, { version, permissions: more, confirmed: [] }, 'PUT');
    expect(recorded()).toEqual([
      { type: 'permissions-refused', agentId: WILL, reason: 'not_confirmed' },
    ]);
    const less = await send(
      path,
      { version, permissions: {}, confirmed: [] },
      'PUT',
    );
    expect(less.status).toBe(200);
    const last = recorded().at(-1);
    expect(last).toMatchObject({
      type: 'permissions-changed',
      agentId: WILL,
      version: version + 1,
      added: 0,
    });
    expect(last && 'removed' in last && last.removed).toBeGreaterThan(0);
  });

  it('leaves entries by trying the approvals, without their details', async () => {
    await send(`${APPROVALS_PATH}/test`);
    const approvalId = String(
      (office.audit.entries().at(-1)?.event as { approvalId?: string })
        .approvalId,
    );
    const socket = new WebSocket(
      `ws://127.0.0.1:${office.port}${EVENTS_PATH}`,
      { headers: { origin: ORIGIN, cookie: session.cookie } },
    );
    const [data] = (await once(socket, 'message')) as [Buffer];
    socket.terminate();
    const { approvals } = JSON.parse(data.toString()) as {
      approvals: { digest: string }[];
    };
    const { digest } = approvals[0]!;
    await send(`${APPROVALS_PATH}/${approvalId}/decision`, {
      decision: 'approve',
      digest,
    });
    const about = {
      approvalId,
      agentId: 'agent-01',
      tool: 'email.send',
      scope: 'external-email',
      test: 1,
    };
    expect(recorded()).toEqual([
      { type: 'approval-requested', ...about },
      { type: 'approval-approved', ...about },
    ]);
    expect(JSON.stringify(recorded())).not.toContain('example.com');
  });
});

describe('somebody else', () => {
  it('leaves entries by asking without a right', async () => {
    const origin = 'http://evil.example';
    await office.post(LOGIN_PATH, { password: 'x' }, { origin });
    await office.post(PAUSE_PATH, {});
    await office.post(PAUSE_PATH, {}, { ...session, [CSRF_HEADER]: 'x' });
    for (const headers of [{ origin }, { origin: ORIGIN }]) {
      const socket = new WebSocket(
        `ws://127.0.0.1:${office.port}${EVENTS_PATH}`,
        { headers },
      );
      await once(socket, 'error');
    }
    office.audit.stop();
    const type = 'request-refused';
    expect(recorded()).toEqual([
      { type, reason: 'forbidden_origin' },
      { type, reason: 'not_authenticated' },
      { type, reason: 'csrf_failed' },
      { type, reason: 'forbidden_origin', count: 1 },
      { type, reason: 'not_authenticated', count: 1 },
    ]);
    expect(JSON.stringify(recorded())).not.toContain('evil');
  });
});

describe('without an audit log', () => {
  it('the pause, signing in and signing out still work', async () => {
    breakLog();
    expect((await send(PAUSE_PATH)).status).toBe(204);
    expect((await send(LOGOUT_PATH)).status).toBe(200);
    expect((await send(PAUSE_PATH)).status).toBe(401);
    expect((await send(LOGIN_PATH, { password: 'wrong' })).status).toBe(401);
    session = await credentials(await send(LOGIN_PATH, { password: PASSWORD }));
    expect(office.auditProblems).toHaveLength(1);
    office.database.exec('DROP TRIGGER temp.full');
    office.audit.stop();
    expect(recorded().map(({ type }) => type)).toEqual([
      'audit-interrupted',
      'office-paused',
      'signed-out',
      'request-refused',
      'sign-in-refused',
      'signed-in',
    ]);
  });

  it('no first password is refused either', async () => {
    const fresh = await startTestOffice();
    fresh.database.exec(
      `CREATE TEMP TRIGGER full BEFORE INSERT ON main.audit_events
       BEGIN SELECT RAISE(ABORT, 'full'); END`,
    );
    fresh.auth.needsSetup();
    const setupCode = fresh.codes.at(-1);
    const answer = await fresh.post(SETUP_PATH, {
      setupCode,
      password: PASSWORD,
    });
    expect(answer.status).toBe(200);
    await fresh.stop();
  });

  it('no permission changes, and nothing is approved', async () => {
    await send(`${APPROVALS_PATH}/test`);
    const before = await permissionsOf(WILL);
    breakLog();
    const refused = await send(
      `${AGENTS_PATH}/${WILL}/permissions`,
      { version: before.version, permissions: {}, confirmed: [] },
      'PUT',
    );
    expect(refused.status).toBe(500);
    expect(await permissionsOf(WILL)).toEqual(before);
    const socket = new WebSocket(
      `ws://127.0.0.1:${office.port}${EVENTS_PATH}`,
      { headers: { origin: ORIGIN, cookie: session.cookie } },
    );
    const snapshot = async () => {
      const [data] = (await once(socket, 'message')) as [Buffer];
      return JSON.parse(data.toString()) as {
        approvals: { id: string; digest: string }[];
      };
    };
    const [request] = (await snapshot()).approvals;
    const decide = (decision: string) =>
      send(`${APPROVALS_PATH}/${request!.id}/decision`, {
        decision,
        digest: request!.digest,
      });
    expect((await decide('approve')).status).toBe(500);
    // It still waits, and saying no is always possible.
    expect((await decide('deny')).status).toBe(204);
    socket.terminate();
  });
});

describe('the work of employees', () => {
  const entries = ({ audit }: ReturnType<typeof openOffice>) =>
    audit
      .entries()
      .slice(1)
      .map(({ event }) => event);
  const WORDS = 'Synthetic rent 812';

  it('records which file was read for which task, when it starts', async () => {
    const one = openOffice();
    const fileId = one.keep(WORDS);
    const { id: taskId } = one.add({
      assigneeId: WILL,
      coordinate: false,
      files: [fileId],
    });
    await one.answer('Done');
    expect(entries(one)).toEqual([
      {
        type: 'file-read',
        agentId: WILL,
        taskId,
        fileId,
        version: 1,
        scope: 'finance-documents',
      },
    ]);
    expect(JSON.stringify(entries(one))).not.toMatch(/rent|synthetic-/i);
  });

  it('records what was refused, and that the task stopped', async () => {
    const one = openOffice({ paused: true });
    const fileId = one.keep(WORDS);
    const { id: taskId } = one.add({
      assigneeId: WILL,
      coordinate: false,
      files: [fileId],
      start: false,
    });
    forbid(one.storage, WILL, 'file.read', 'finance-documents');
    one.control.paused = false;
    one.tasks.enqueue(taskId, one.of(taskId).task.version);
    await settle();
    expect(entries(one)).toEqual([
      {
        type: 'tool-refused',
        agentId: WILL,
        taskId,
        tool: 'file.read',
        fileId,
        scope: 'finance-documents',
        reason: 'out_of_scope',
      },
      { type: 'work-stopped', agentId: WILL, taskId, reason: 'file_revoked' },
    ]);
  });

  it('records that an approval is missing', () => {
    const one = openOffice();
    const fileId = one.keep(WORDS);
    storeGrants(one.storage, WILL, () => ({
      'file.read': { 'finance-documents': 'approval' },
    }));
    expect(
      one.reader.problemWith({ agentId: WILL, workId: ID }, [fileId]),
    ).toBe('file_revoked');
    expect(entries(one)).toMatchObject([
      { reason: 'approval_required', taskId: ID },
    ]);
  });

  it('records only what was really refused', async () => {
    const one = openOffice();
    const { id } = await one.divided();
    one.tasks.details(id);
    one.tasks.delegates();
    one.files.list();
    expect(entries(one)).toEqual([]);
  });

  it('links a part with its mission', async () => {
    const one = openOffice();
    const { id: missionId, parts } = await one.divided();
    await settle();
    storeGrants(one.storage, 'agent-01', () => ({}));
    one.tasks.revalidate();
    await settle();
    const [stopped] = entries(one).filter(
      ({ type }) => type === 'work-stopped',
    );
    expect(parts.map(({ id }) => id)).toContain(
      (stopped as { taskId: string }).taskId,
    );
    expect(stopped).toMatchObject({ missionId, reason: 'not_allowed' });
  });

  it('records a plan that is not valid', async () => {
    const one = openOffice();
    const { id: taskId } = one.add();
    await one.answer('I would rather delete everything');
    expect(entries(one)).toEqual([
      {
        type: 'tool-refused',
        agentId: 'agent-01',
        taskId,
        tool: 'task.create',
        reason: 'invalid_proposal',
      },
    ]);
  });

  it('records permissions that were changed from outside', () => {
    const one = openOffice();
    one.storage.database.exec(
      `DELETE FROM current_permissions WHERE agent_id = '${WILL}'`,
    );
    one.roster.grantsOf(WILL);
    one.roster.grantsOf(WILL);
    expect(entries(one)).toEqual([
      { type: 'permissions-damaged', agentId: WILL },
    ]);
  });
});

const ID = '00000000-0000-4000-8000-000000000001';

it('has no field for words, names, places or secrets', () => {
  const fields = new Set(
    Object.values(AUDIT_EVENTS).flatMap(({ needs, may }) => [...needs, ...may]),
  );
  expect([...fields].toSorted()).toEqual([
    'added',
    'agentId',
    'approvalId',
    'automatic',
    'backupId',
    'changed',
    'conversationId',
    'count',
    'data',
    'fileId',
    'first',
    'foreign',
    'kind',
    'last',
    'log',
    'marker',
    'meetingId',
    'missing',
    'missionId',
    'outcome',
    'reason',
    'removed',
    'restoredFrom',
    'scope',
    'taskId',
    'test',
    'tool',
    'version',
  ]);
});
