// What is stored about the CEO, and the readable copy. Synthetic data only.
import {
  CHAT_PATH,
  DAMAGED_ENTRIES_HEADER,
  DATA_KINDS,
  INTERFACE_SETTINGS_PATH,
  isPrivacyOverview,
  LOGOUT_PATH,
  PRIVACY_EXPORT_PATH,
  PRIVACY_PATH,
  type DataKind,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NO_AUDIT } from '../audit/recorder.ts';
import { openOffice, settle, SOPHIE, WILL } from '../testMission.ts';
import {
  expectError,
  openTestStorage,
  ORIGIN,
  PASSWORD,
  startTestOffice,
} from '../testing.ts';
import { createPrivacy } from './privacy.ts';
import { EXCLUDED, TABLES } from './tables.ts';

type Entry = Record<string, unknown>;
interface Export {
  damaged: Entry[];
  notIncluded: Entry;
  data: Record<string, Record<string, Entry[]>>;
}

function ok<Result>(result: Result | string): Result {
  if (typeof result === 'string') throw new Error(result);
  return result;
}

const storage = openTestStorage();
const { database } = storage;
let office: Awaited<ReturnType<typeof startTestOffice>>;
let ceo: Record<string, string>;

/** One of everything, made by the parts of the office themselves. */
async function fill() {
  const work = openOffice({ storage });
  ok(
    work.memories.add({
      id: randomUUID(),
      kind: 'preference',
      text: 'Synthetic memory',
      audience: { type: 'selected', agentIds: [WILL], departmentIds: [] },
    }),
  );
  work.keep('content', 'ceo-private', { path: 'Synthetic/file.txt' });
  const { id } = await work.divided([
    [WILL, 'Budget'],
    [SOPHIE, 'Route', [1]],
  ]);
  await work.answer('Result of Will');
  await work.answer('Result of Sophie');
  await work.answer('Final report');
  expect(work.of(id).task.state).toBe('completed');
  const { id: taskId } = work.add({ coordinate: false, start: false });
  const meetingId = randomUUID();
  const asked = work.meetings.propose({
    id: meetingId,
    taskId,
    language: 'en-GB',
  });
  await settle();
  await work.answer(
    JSON.stringify({
      useful: true,
      reason: 'Synthetic reason',
      title: 'Synthetic meeting',
      purpose: 'Synthetic purpose',
      agenda: ['Synthetic point'],
      colleagues: ['Will'],
    }),
  );
  await asked;
  ok(work.meetings.attend(meetingId, 'attend'));
  const { version } = work.meetings.details(meetingId)!.meeting;
  ok(work.meetings.begin(meetingId, version));
  await settle();
  ok(
    work.meetings.remark(meetingId, {
      id: randomUUID(),
      to: WILL,
      text: 'Synthetic remark',
      answer: false,
    }),
  );
  await work.answer('Synthetic contribution');
}

beforeAll(async () => {
  await fill();
  office = await startTestOffice({ storage });
  ceo = await office.setUp();
  const id = randomUUID();
  const chat = { id, agentId: SOPHIE, title: 'Synthetic', context: 'About' };
  expect((await office.post(CHAT_PATH, chat, ceo)).status).toBe(200);
  await office.post(
    `${CHAT_PATH}/${id}/messages`,
    { text: 'Synthetic question', language: 'en-GB', after: 0 },
    ceo,
  );
  await fetch(office.baseUrl + INTERFACE_SETTINGS_PATH, {
    method: 'PUT',
    headers: { ...ceo, origin: ORIGIN, 'content-type': 'text/plain' },
    body: JSON.stringify({ 'office.theme': 'dark' }),
  });
});
afterAll(async () => {
  await office.stop();
});

const ask = (body: unknown, headers = ceo) =>
  office.post(PRIVACY_EXPORT_PATH, body, headers);
const exported = async (kinds: readonly DataKind[] = DATA_KINDS) => {
  const response = await ask({ kinds, password: PASSWORD });
  expect(response.status).toBe(200);
  const text = await response.text();
  return { response, text, file: JSON.parse(text) as Export };
};
const columnsOf = (table: string) =>
  database.prepare(`SELECT name, type FROM pragma_table_info(?)`).all(table);

describe('every table', () => {
  it('is shown, or left out with a reason', () => {
    const stored = database
      .prepare(
        `SELECT name FROM sqlite_schema WHERE type = 'table'
           AND name NOT LIKE 'sqlite_%'`,
      )
      .all()
      .map(({ name }) => String(name));
    expect(
      [...TABLES.map(({ name }) => name), ...Object.keys(EXCLUDED)].toSorted(),
    ).toEqual(stored.toSorted());
  });

  it('says what to do with each encrypted or secret column', () => {
    for (const { name, texts = {}, left = {}, json = [] } of TABLES) {
      const columns = columnsOf(name);
      const names = columns.map((one) => one.name);
      for (const column of [
        ...Object.keys(texts),
        ...Object.keys(left),
        ...json,
      ]) {
        expect(names, `${name}.${column}`).toContain(column);
      }
      const handled = [...Object.keys(texts), ...Object.keys(left)];
      for (const column of columns) {
        if (
          column.type === 'BLOB' ||
          /hash|token|secret/.test(String(column.name))
        ) {
          expect(handled, name).toContain(column.name);
        }
      }
    }
  });
});

describe('an export', () => {
  it('holds every row, and opens every kind of text', async () => {
    const { response, file } = await exported();
    expect(response.headers.get('content-disposition')).toBe('attachment');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get(DAMAGED_ENTRIES_HEADER)).toBe('0');
    expect(file.damaged).toEqual([]);
    for (const { name, kind, texts = {}, left = {} } of TABLES) {
      const rows = file.data[kind]![name]!;
      // The export itself adds to the audit log.
      if (name !== 'audit_events') {
        const count = database
          .prepare(`SELECT count(*) AS n FROM ${name}`)
          .get();
        expect(rows, name).toHaveLength(Number(count?.n));
      }
      for (const column of Object.keys(texts)) {
        // Only differs from what was typed in rare cases.
        if (column === 'for_model') continue;
        expect(
          rows.some((row) => row[column] !== null),
          `${name}.${column}`,
        ).toBe(true);
      }
      for (const column of Object.keys(left)) {
        expect(rows.every((row) => !(column in row))).toBe(true);
        expect(file.notIncluded).toHaveProperty([`${name}.${column}`]);
      }
    }
  });

  it('matches what is stored', async () => {
    const { text, file } = await exported();
    for (const words of [
      'Synthetic memory',
      'Synthetic/file.txt',
      'Result of Will',
      'Final report',
      'Synthetic reason',
      'Synthetic remark',
      'Synthetic contribution',
      'Synthetic question',
    ]) {
      expect(text).toContain(words);
    }
    expect(file.data.tasks!.task_executions).toContainEqual(
      expect.objectContaining({ agent_id: WILL, result: 'Result of Will' }),
    );
    const [task] = file.data.tasks!.tasks!;
    expect(task!.created_at).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/);
    expect(file.data.settings!.interface_settings![0]!.content).toEqual({
      'office.theme': 'dark',
    });
  });

  it('holds nothing that protects the office', async () => {
    const { text } = await exported();
    const { password_hash: hash } = database
      .prepare('SELECT password_hash FROM users')
      .get()!;
    const { token_hash: token } = database
      .prepare('SELECT token_hash FROM sessions')
      .get()!;
    for (const secret of [
      PASSWORD,
      String(hash),
      String(token),
      ceo.cookie!.split('=')[1]!,
      ceo['x-csrf-token']!,
      'Uint8Array',
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it('holds only what was chosen, and the log only how much', async () => {
    const { file } = await exported(['memories', 'files']);
    expect(Object.keys(file.data)).toEqual(['memories', 'files']);
    const latest = office.audit.entries().slice(-2);
    expect(latest.map(({ event }) => event)).toEqual([
      { type: 'data-exported', data: 'memories', count: 1 },
      { type: 'data-exported', data: 'files', count: 1 },
    ]);
  });

  it('goes on with damaged entries, and names them', async () => {
    const before = database.prepare('SELECT content FROM memories').get()!;
    try {
      database.exec(`
        PRAGMA ignore_check_constraints = ON;
        UPDATE memories SET content = zeroblob(40);
        UPDATE ai_requests SET started_at = 9223372036854775807;
        UPDATE files SET created_at = -1`);
      const { response, file } = await exported();
      expect(response.headers.get(DAMAGED_ENTRIES_HEADER)).toBe('1');
      expect(file.damaged).toEqual([
        { table: 'memories', entry: 1, column: 'content' },
      ]);
      expect(file.data.memories!.memories![0]!.content).toBeNull();
      expect(file.data.activity!.ai_requests![0]!.started_at).toBe(
        '9223372036854775807',
      );
      const body: unknown = await (
        await fetch(office.baseUrl + PRIVACY_PATH, { headers: ceo })
      ).json();
      expect(isPrivacyOverview(body)).toBe(true);
    } finally {
      database
        .prepare('UPDATE memories SET content = ?')
        .run(before.content as Uint8Array);
      database.exec(`UPDATE files SET created_at = 1;
        UPDATE ai_requests SET started_at = 1;
        PRAGMA ignore_check_constraints = OFF`);
    }
  });

  it('does not happen without an entry in the audit log', () => {
    const privacy = createPrivacy({
      storage,
      audit: {
        ...NO_AUDIT,
        demand: () => {
          throw new Error('The disk is full');
        },
      },
    });
    expect(() => privacy.export(['memories'])).toThrow('The disk is full');
  });

  it('is refused without the password, session, token or right page', async () => {
    const entries = () =>
      office.audit
        .entries()
        .filter(({ event }) => event.type === 'data-exported').length;
    const before = entries();
    const body = { kinds: ['tasks'], password: PASSWORD };
    await expectError(await ask(body, {}), 401, 'not_authenticated');
    await expectError(
      await ask(body, { cookie: ceo.cookie! }),
      403,
      'csrf_failed',
    );
    await expectError(
      await ask(body, { ...ceo, origin: 'https://example.com' }),
      403,
      'forbidden_origin',
    );
    for (const wrong of [
      {},
      { kinds: ['tasks'] },
      { ...body, kinds: [] },
      { ...body, kinds: ['tasks', 'tasks'] },
      { ...body, kinds: ['sessions'] },
      { ...body, kinds: 'tasks' },
      { ...body, more: 1 },
      { ...body, password: 1 },
      { ...body, password: 'x'.repeat(1_001) },
    ]) {
      await expectError(await ask(wrong), 400, 'invalid_request');
    }
    await expectError(
      await ask({ ...body, password: 'synthetic wrong phrase' }),
      401,
      'invalid_password',
    );
    expect(office.audit.entries().at(-1)?.event).toMatchObject({
      type: 'password-refused',
    });
    expect(entries()).toBe(before);
  });
});

describe('the overview', () => {
  it('counts each kind, and says since when', async () => {
    const response = await fetch(office.baseUrl + PRIVACY_PATH, {
      headers: ceo,
    });
    const body: unknown = await response.json();
    if (!isPrivacyOverview(body)) throw new Error('Invalid');
    const count = (kind: DataKind) =>
      body.data.find((one) => one.kind === kind)!;
    expect(count('tasks').count).toBe(4);
    expect(count('employees').count).toBe(7);
    expect(count('approvals')).toMatchObject({ count: 0, since: null });
    for (const kind of ['conversations', 'meetings', 'memories', 'files']) {
      expect(count(kind as DataKind).count, kind).toBe(1);
      expect(count(kind as DataKind).since, kind).toBeGreaterThan(0);
    }
    // No word of it.
    expect(JSON.stringify(body)).not.toContain('Synthetic');
  });
});

it('a sign-out while the password is checked ends the export', async () => {
  const { cookie, 'x-csrf-token': token } = ceo;
  const headers = { cookie: cookie!, 'x-csrf-token': token! };
  const waiting = ask({ kinds: ['tasks'], password: PASSWORD }, headers);
  await office.post(LOGOUT_PATH, {}, headers);
  await expectError(await waiting, 401, 'not_authenticated');
});
