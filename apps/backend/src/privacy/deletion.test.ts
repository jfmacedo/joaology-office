// Deleting for good. Who may read what must never grow by it. Synthetic data only.
import {
  DELETION_PATH,
  DELETION_PREVIEW_PATH,
  LOGOUT_PATH,
  SESSION_PATH,
  type DeletionPreview,
  type DeletionTarget,
  type Meeting,
  type TaskState,
} from '@office/shared';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import { createAudit } from '../audit/audit.ts';
import { NO_AUDIT } from '../audit/recorder.ts';
import { openDatabase } from '../storage/database.ts';
import { createKeyFile } from '../testKeys.ts';
import {
  createVaultMemory,
  JULIA,
  openOffice,
  settle,
  SOPHIE,
  WILL,
} from '../testMission.ts';
import {
  expectError,
  openTestStorage,
  PASSWORD,
  startTestOffice,
} from '../testing.ts';
import { createDeletion } from './deletion.ts';

type Work = ReturnType<typeof openOffice>;

function ok<Result>(result: Result | string): Result {
  if (typeof result === 'string') throw new Error(result);
  return result;
}
const task = (id: string): DeletionTarget => ({ type: 'task', id });
const remove = (
  { deletion }: Pick<Work, 'deletion'>,
  target: DeletionTarget,
  deleteFiles = false,
) => {
  const { digest } = ok(deletion.preview(target));
  return deletion.delete({ target, digest, deleteFiles });
};
const count = ({ storage }: Pick<Work, 'storage'>, table: string) =>
  Number(
    storage.database.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n,
  );
const rows = ({ storage }: Pick<Work, 'storage'>, sql: string) =>
  storage.database.prepare(sql).all();

/** Every table in which one of these still stands. */
const tablesWith = ({ storage }: Pick<Work, 'storage'>, ids: string[]) =>
  rows({ storage }, "SELECT name FROM sqlite_schema WHERE type='table'")
    .map(({ name }) => String(name))
    .filter((table) =>
      storage.database
        .prepare(`SELECT * FROM ${table}`)
        .all()
        .some((row) =>
          Object.values(row).some((value) => ids.includes(String(value))),
        ),
    );

/** A finished mission of two parts that build on each other, with its report. */
async function mission(work: Work) {
  const { id, parts } = await work.divided([
    [WILL, 'Budget'],
    [SOPHIE, 'Route', [1]],
  ]);
  await work.answer('Result of Will');
  await work.answer('Result of Sophie');
  await work.answer('Final report');
  expect(work.of(id).task.state).toBe('completed');
  return { id, ids: [id, ...parts.map((one) => one.id)] };
}
const result = (work: Work, taskId: string, path = 'kept.md') =>
  ok(
    work.files.addResult({
      id: randomUUID(),
      taskId,
      attempt: work.of(taskId).executions[0]!.attempt,
      path,
    }),
  );
const remember = (work: Work, taskId: string) => {
  const memory = ok(
    work.memories.add({
      id: randomUUID(),
      kind: 'fact',
      text: 'Synthetic memory',
      audience: { type: 'private', agentId: WILL },
    }),
  );
  work.storage.database
    .prepare(
      `UPDATE memories SET origin = 'suggestion', suggested_by = ?,
         source = 'task', task_id = ?, model = 'test:1', simulated = 1
       WHERE id = ?`,
    )
    .run(SOPHIE, taskId, memory.id);
  return memory.id;
};
/** A finished meeting with one action item, which became a task. */
async function meeting(work: Work, taskId: string | null = null) {
  const id = randomUUID();
  ok(
    work.meetings.add({
      id,
      title: 'Synthetic meeting',
      purpose: '',
      agenda: ['Synthetic point'],
      participants: [SOPHIE, WILL],
      taskId,
      language: 'en-GB',
    }),
  );
  const state = () => work.meetings.details(id)!.meeting;
  ok(work.meetings.begin(id, state().version));
  for (let turn = 0; turn < 20 && !state().closing; turn++) {
    await work.answer('Synthetic contribution');
  }
  await work.answer(
    JSON.stringify({
      summary: 'Synthetic summary',
      decisions: [],
      open_questions: [],
      action_items: [
        { employee: 'Will', title: 'Ask', description: 'Ask.', from: [1] },
      ],
    }),
  );
  expect(state()).toMatchObject({ state: 'completed' } satisfies {
    state: Meeting['state'];
  });
  const { minutes } = ok(work.meetings.addTasks(id, [0]));
  return { id, madeId: minutes!.actions[0]!.taskId! };
}

describe('a mission', () => {
  it('goes with everything that belongs to it, and nothing else', async () => {
    const work = openOffice();
    const other = work.add({ coordinate: false, start: false });
    const { id, ids } = await mission(work);
    const about = await meeting(work, id);
    const memoryId = remember(work, id);
    const executions = rows(work, 'SELECT id FROM task_executions').map((row) =>
      String(row.id),
    );
    const preview = ok(work.deletion.preview(task(id)));
    expect(preview).toMatchObject({
      running: false,
      meetings: [{ id: about.id, name: 'Synthetic meeting' }],
      memories: 1,
      files: [],
      versions: [],
    });
    expect(preview.tasks.map((one) => one.id).toSorted()).toEqual(
      [...ids, about.madeId].toSorted(),
    );
    expect(remove(work, task(id))).toBeUndefined();

    expect(rows(work, 'SELECT id FROM tasks')).toEqual([{ id: other.id }]);
    for (const table of [
      'task_executions',
      'task_plans',
      'task_reports',
      'task_report_parts',
      'task_dependencies',
      'agent_messages',
      'meetings',
      'meeting_executions',
      'meeting_participants',
      'meeting_tasks',
    ]) {
      expect(count(work, table), table).toBe(0);
    }
    const gone = [...ids, about.id, about.madeId, ...executions];
    expect(tablesWith(work, gone)).toEqual([]);
    expect(rows(work, 'PRAGMA foreign_key_check')).toEqual([]);
    expect(work.meetings.list().meetings).toEqual([]);
    expect(work.tasks.list().map((one) => one.id)).toEqual([other.id]);

    // The memory stays as it was, for exactly the same employee.
    const [memory] = work.memories.list().memories;
    expect(memory).toMatchObject({
      id: memoryId,
      text: 'Synthetic memory',
      audience: { type: 'private', agentId: WILL },
      suggested: { agentId: SOPHIE, source: { type: 'task', taskId: null } },
    });
    expect(work.memories.mayUseAll(WILL, [memoryId])).toBe(true);
    expect(work.memories.mayUseAll(SOPHIE, [memoryId])).toBe(false);
    expect(work.events.find((event) => event.type === 'deleted')).toMatchObject(
      { meetingIds: [about.id] },
    );
    expect(work.problems).toEqual([]);
  });

  it('is never deleted in parts', async () => {
    const work = openOffice();
    const { ids } = await mission(work);
    expect(work.deletion.preview(task(ids[1]!))).toBe('not_available');
    expect(
      work.deletion.delete({
        target: task(ids[1]!),
        digest: 'any',
        deleteFiles: true,
      }),
    ).toBe('not_available');
    expect(count(work, 'tasks')).toBe(3);
  });

  it('can be deleted although its texts are damaged', () => {
    const work = openOffice();
    const { id } = work.add({ coordinate: false, start: false });
    work.storage.database.exec('UPDATE tasks SET title = zeroblob(40)');
    expect(ok(work.deletion.preview(task(id))).tasks).toEqual([
      { id, name: null },
    ]);
    expect(remove(work, task(id))).toBeUndefined();
    expect(count(work, 'tasks')).toBe(0);
  });
});

describe('a meeting', () => {
  it('goes with the tasks made from it, but not with the task it is about', async () => {
    const work = openOffice();
    const { id: taskId } = work.add({ coordinate: false, start: false });
    const { id, madeId } = await meeting(work, taskId);
    const preview = ok(work.deletion.preview({ type: 'meeting', id }));
    expect(preview.tasks.map((one) => one.id)).toEqual([madeId]);
    expect(remove(work, { type: 'meeting', id })).toBeUndefined();
    expect(rows(work, 'SELECT id FROM tasks')).toEqual([{ id: taskId }]);
    expect(count(work, 'meetings')).toBe(0);
    expect(tablesWith(work, [id, madeId])).toEqual([]);
  });

  it('stays when only a task made from it is deleted', async () => {
    const work = openOffice();
    const { id, madeId } = await meeting(work);
    expect(remove(work, task(madeId))).toBeUndefined();
    const { minutes } = work.meetings.details(id)!;
    expect(minutes?.actions[0]?.taskId).toBeUndefined();
  });
});

describe('saved results', () => {
  it('stay for the CEO alone, with what was said about them', async () => {
    const work = openOffice();
    const { id, ids } = await mission(work);
    const own = result(work, ids[1]!);
    const shared = result(work, id, 'shared.md');
    ok(
      work.files.change(shared.id, {
        version: shared.version,
        path: shared.path,
        area: 'finance-documents',
        agentId: null,
        taskIds: shared.taskIds,
      }),
    );
    const may = (agentId: string, fileId: string) =>
      work.reader.mayReadAll({ agentId, workId: randomUUID() }, [fileId]);
    expect(may(WILL, own.id)).toBe(true);
    const preview = ok(work.deletion.preview(task(id)));
    expect(preview.files).toEqual([
      { id: own.id, name: 'kept.md' },
      { id: shared.id, name: 'shared.md' },
    ]);
    expect(remove(work, task(id))).toBeUndefined();

    for (const file of [own, shared]) {
      expect(work.files.find(file.id)).toMatchObject({
        area: 'ceo-private',
        agentId: null,
        taskIds: [],
        // Otherwise an invented result would look like a real one.
        generated: { model: 'test:1', simulated: true, complete: true },
      });
      for (const agentId of [SOPHIE, WILL, JULIA]) {
        expect(may(agentId, file.id)).toBe(false);
      }
    }
    expect(String(work.files.content(own.id))).toBe('Result of Will');
    // Also in the workspace where it was, because nobody knows its sources.
    const kept = work.files.find(own.id)!;
    ok(
      work.files.change(own.id, {
        version: kept.version,
        path: kept.path,
        area: 'own-workspace',
        agentId: WILL,
        taskIds: [],
      }),
    );
    expect(may(WILL, own.id)).toBe(false);
  });

  it('are deleted too if the CEO wants it', async () => {
    const work = openOffice();
    const { id } = await mission(work);
    const file = result(work, id);
    // Somebody else has it as well, and then only knows that there was one.
    const other = work.add({
      assigneeId: file.agentId!,
      coordinate: false,
      start: false,
      files: [file.id],
    });
    expect(remove(work, task(id), true)).toBeUndefined();
    expect(work.files.find(file.id)).toBeUndefined();
    expect(count(work, 'files')).toBe(0);
    expect(work.kept.contents.size).toBe(0);
    expect(work.of(other.id).task.files).toEqual([null]);
  });

  it('are removed at the next start if that was interrupted', async () => {
    const storage = openTestStorage();
    const kept = createVaultMemory();
    const full = vi.spyOn(kept.vault, 'remove').mockImplementation(() => {
      throw new Error('the disk is gone');
    });
    const work = openOffice({ storage, kept });
    const { id } = await mission(work);
    const file = result(work, id);
    expect(remove(work, task(id), true)).toBeUndefined();
    // The task is gone, and nobody sees the file any more.
    expect(count(work, 'tasks')).toBe(0);
    expect(work.files.find(file.id)).toBeUndefined();
    expect(kept.contents.size).toBe(1);
    full.mockRestore();
    openOffice({ storage, kept }).files.start();
    expect(kept.contents.size).toBe(0);
    expect(count(work, 'files')).toBe(0);
  });
});

describe('a deletion is refused', () => {
  it('while something goes on, until the CEO has cancelled it', async () => {
    const work = openOffice();
    const { id } = await work.divided();
    await settle();
    const preview = ok(work.deletion.preview(task(id)));
    expect(preview.running).toBe(true);
    const request = { target: task(id), deleteFiles: false };
    expect(work.deletion.delete({ ...request, digest: preview.digest })).toBe(
      'work_running',
    );
    expect(count(work, 'tasks')).toBe(3);
    ok(work.tasks.cancel(id));
    // What was seen was something else.
    expect(work.deletion.delete({ ...request, digest: preview.digest })).toBe(
      'outdated',
    );
    expect(remove(work, task(id))).toBeUndefined();
    // The late answer of a cancelled attempt brings nothing back.
    work.requests.at(-1)?.answer('Late answer');
    await settle();
    expect(count(work, 'tasks')).toBe(0);
    expect(count(work, 'task_executions')).toBe(0);
    expect(work.problems).toEqual([]);
  });

  it.each(['queued', 'waiting_dependency', 'awaiting_approval'] as const)(
    'for a task that is %s',
    (state: TaskState) => {
      const work = openOffice({ paused: true });
      const { id } = work.add({ coordinate: false, start: false });
      work.storage.database
        .prepare('UPDATE tasks SET status = ?, queued_at = 1')
        .run(state);
      expect(remove(work, task(id))).toBe('work_running');
    },
  );

  it('for a meeting that is going on', async () => {
    const work = openOffice();
    const { id: taskId } = work.add({ coordinate: false, start: false });
    const id = randomUUID();
    const added = ok(
      work.meetings.add({
        id,
        title: 'Synthetic meeting',
        purpose: '',
        agenda: ['Synthetic point'],
        participants: [SOPHIE, WILL],
        taskId,
        language: 'en-GB',
      }),
    );
    ok(work.meetings.begin(id, added.version));
    await settle();
    // Also for the task that it is about.
    expect(remove(work, task(taskId))).toBe('work_running');
    expect(remove(work, { type: 'meeting', id })).toBe('work_running');
    ok(work.meetings.cancel(id));
    expect(remove(work, task(taskId))).toBeUndefined();
    await settle();
    expect(work.meetings.inRoom()).toBeUndefined();
    expect(work.problems).toEqual([]);
  });

  it.each([
    ['a change', (work: Work, id: string) => void work.tasks.cancel(id)],
    ['a saved result', (work: Work, id: string) => void result(work, id)],
    ['a memory', (work: Work, id: string) => void remember(work, id)],
  ])('after %s since the preview', async (_name, change) => {
    const work = openOffice();
    const { id } = work.add({ coordinate: false });
    await work.answer('Result', false);
    expect(work.of(id).task.state).toBe('failed');
    const { digest } = ok(work.deletion.preview(task(id)));
    if (_name === 'a change') {
      ok(
        work.tasks.change(id, {
          version: work.of(id).task.version,
          title: 'Other',
        }),
      );
    } else change(work, id);
    const request = { target: task(id), digest, deleteFiles: true };
    expect(work.deletion.delete(request)).toBe('outdated');
    expect(count(work, 'tasks')).toBe(1);
  });

  it('with a preview of something else', () => {
    const work = openOffice();
    const [one, other] = [0, 1].map(
      () => work.add({ coordinate: false, start: false }).id,
    );
    const { digest } = ok(work.deletion.preview(task(one!)));
    const request = { digest, deleteFiles: false };
    expect(work.deletion.delete({ ...request, target: task(other!) })).toBe(
      'outdated',
    );
    const unknown = task(randomUUID());
    expect(work.deletion.delete({ ...request, target: unknown })).toBe(
      'not_found',
    );
  });

  it('completely, if the audit log can’t record it', async () => {
    const work = openOffice();
    const { id } = await mission(work);
    const file = result(work, id);
    const deletion = createDeletion({
      storage: work.storage,
      files: work.files,
      live: { publish: () => undefined },
      audit: {
        ...NO_AUDIT,
        demand: () => {
          throw new Error('the disk is full');
        },
      },
    });
    const before = count(work, 'task_executions');
    expect(() => remove({ deletion }, task(id), true)).toThrow('disk is full');
    expect(count(work, 'tasks')).toBe(3);
    expect(count(work, 'task_executions')).toBe(before);
    expect(work.files.find(file.id)).toEqual(file);
  });
});

describe('earlier versions of a profile', () => {
  const change = (work: Work, version: number, personality: string) =>
    ok(work.roster.change(WILL, { version, personality }));
  const versions = (work: Work) =>
    work.roster.versionsOf(WILL)!.map(({ version }) => version);
  const profile = (version: number | null): DeletionTarget => ({
    type: 'profile',
    agentId: WILL,
    version,
  });
  const open = () => {
    const work = openOffice();
    change(work, 1, 'Second');
    change(work, 2, 'Third');
    change(work, 3, 'Fourth');
    return work;
  };

  it('go one at a time, or all of them, but never the present one', () => {
    const work = open();
    const before = work.roster.find(WILL);
    expect(work.deletion.preview(profile(4))).toBe('not_available');
    expect(work.deletion.preview(profile(9))).toBe('not_found');
    expect(remove(work, profile(2))).toBeUndefined();
    expect(versions(work)).toEqual([4, 3, 1]);
    expect(ok(work.deletion.preview(profile(null))).versions).toEqual([1, 3]);
    expect(remove(work, profile(null))).toBeUndefined();
    expect(versions(work)).toEqual([4]);
    expect(work.roster.find(WILL)).toEqual(before);
    expect(work.deletion.preview(profile(null))).toBe('not_found');
    // Nobody else is affected, and numbers are never used twice.
    expect(work.roster.versionsOf(SOPHIE)).toHaveLength(1);
    expect(change(work, 4, 'Fifth').version).toBe(5);
  });

  it('are refused if the profile has changed since the preview', () => {
    const work = open();
    const target = profile(null);
    const { digest } = ok(work.deletion.preview(target));
    change(work, 4, 'Fifth');
    expect(work.deletion.delete({ target, digest, deleteFiles: false })).toBe(
      'outdated',
    );
    expect(versions(work)).toHaveLength(5);
  });
});

describe('the audit log', () => {
  it('says what was deleted and how much, without a word of it', async () => {
    const work = openOffice();
    const { id } = await mission(work);
    result(work, id);
    remove(work, task(id), true);
    ok(work.roster.change(WILL, { version: 1, personality: 'Second' }));
    remove(work, { type: 'profile', agentId: WILL, version: 1 });
    const entries = work.audit
      .entries()
      .map(({ event }) => event)
      .filter(({ type }) => type === 'data-deleted');
    expect(entries).toEqual([
      { type: 'data-deleted', data: 'tasks', count: 3, taskId: id },
      { type: 'data-deleted', data: 'files', count: 1, taskId: id },
      {
        type: 'data-deleted',
        data: 'employees',
        count: 1,
        agentId: WILL,
        version: 1,
      },
    ]);
  });
});

describe('a process that is killed', () => {
  let base: string;
  beforeAll(() => {
    base = mkdtempSync(join(tmpdir(), 'office-test-'));
  });
  afterAll(() => {
    rmSync(base, { recursive: true });
  });

  it.each([
    ['during the deletion', 'demand', 3, 'stored'],
    ['before the files are gone', 'finishRemovals', 0, 'deleting'],
  ] as const)('%s leaves all or nothing', async (_when, at, left, state) => {
    const folder = join(base, at);
    mkdirSync(folder);
    const keys = `${folder}-keys.json`;
    const open = () => openDatabase(folder, createKeyFile(keys));
    const storage = open();
    const kept = createVaultMemory();
    const work = openOffice({ storage, kept });
    const { id } = await mission(work);
    result(work, id);
    work.tasks.stop();
    storage.database.close();
    const urlOf = (path: string) =>
      JSON.stringify(new URL(path, import.meta.url).href);
    const program = `
      import { openDatabase } from ${urlOf('../storage/database.ts')};
      import { createKeyFile } from ${urlOf('../testKeys.ts')};
      import { createDeletion } from ${urlOf('./deletion.ts')};
      const [folder, keys, id, at] = process.argv.slice(1);
      const end = (name) => () => {
        if (name === at) process.kill(process.pid, 'SIGKILL');
      };
      const deletion = createDeletion({
        storage: openDatabase(folder, createKeyFile(keys)),
        audit: { demand: end('demand'), record() {} },
        files: { finishRemovals: end('finishRemovals') },
        live: { publish() {} },
      });
      const target = { type: 'task', id };
      const { digest } = deletion.preview(target);
      deletion.delete({ target, digest, deleteFiles: true });
    `;
    const child = spawnSync(
      process.execPath,
      [
        '--disable-warning=ExperimentalWarning',
        '--input-type=module',
        '-e',
        program,
        folder,
        keys,
        id,
        at,
      ],
      { encoding: 'utf8' },
    );
    expect(child.signal, child.stderr).toBe('SIGKILL');

    const after = { storage: open() };
    expect(count(after, 'tasks')).toBe(left);
    expect(rows(after, 'SELECT state FROM files')).toEqual([{ state }]);
    expect(rows(after, 'PRAGMA foreign_key_check')).toEqual([]);
    expect(rows(after, 'PRAGMA integrity_check')).toEqual([
      { integrity_check: 'ok' },
    ]);
    const next = openOffice({ ...after, kept });
    next.files.start();
    expect(kept.contents.size).toBe(left === 0 ? 0 : 1);
    next.tasks.stop();
    after.storage.database.close();
  });
});

describe('only the CEO', () => {
  let office: Awaited<ReturnType<typeof startTestOffice>>;
  let ceo: Record<string, string>;
  let id: string;
  beforeAll(async () => {
    const storage = openTestStorage();
    const work = openOffice({ storage });
    id = work.add({ coordinate: false, start: false }).id;
    office = await startTestOffice({ storage });
    ceo = await office.setUp();
  });
  afterAll(async () => {
    await office.stop();
  });
  const left = () =>
    Number(office.database.prepare('SELECT count(*) AS n FROM tasks').get()?.n);
  const preview = async () => {
    const response = await office.post(DELETION_PREVIEW_PATH, task(id), ceo);
    expect(response.status).toBe(200);
    return (await response.json()) as DeletionPreview;
  };
  const request = async (change: object = {}) => ({
    target: task(id),
    digest: (await preview()).digest,
    deleteFiles: false,
    password: PASSWORD,
    ...change,
  });

  it('can see a preview, and it changes nothing', async () => {
    expect((await preview()).tasks).toEqual([
      { id, name: 'Plan a trip to Lisbon' },
    ]);
    expect(left()).toBe(1);
    await expectError(
      await office.post(DELETION_PREVIEW_PATH, task(id)),
      401,
      'not_authenticated',
    );
  });

  it('can delete, and only with everything that proves it', async () => {
    const body = await request();
    const { cookie } = ceo;
    for (const [headers, status, error] of [
      [{}, 401, 'not_authenticated'],
      [{ cookie: cookie! }, 403, 'csrf_failed'],
      [{ ...ceo, origin: 'http://evil.example' }, 403, 'forbidden_origin'],
    ] as const) {
      await expectError(
        await office.post(DELETION_PATH, body, headers),
        status,
        error,
      );
    }
    await expectError(
      await office.post(
        DELETION_PATH,
        { ...body, password: 'not the phrase' },
        ceo,
      ),
      401,
      'invalid_password',
    );
    expect(office.audit.entries().at(-1)?.event).toMatchObject({
      type: 'password-refused',
    });
    expect(left()).toBe(1);
  });

  it.each([
    ['nothing', () => null],
    ['no digest', () => ({ digest: '' })],
    ['something extra', () => ({ everything: true })],
    ['no decision about files', () => ({ deleteFiles: 'yes' })],
    ['another kind', () => ({ target: { type: 'audit', id: 'one' } })],
    [
      'a version below one',
      () => ({
        target: { type: 'profile', agentId: WILL, version: 0 },
      }),
    ],
    ['a longer target', () => ({ target: { ...task(id), all: true } })],
  ])('has to ask for something valid, not %s', async (_name, change) => {
    const body = change() === null ? [] : await request(change()!);
    await expectError(
      await office.post(DELETION_PATH, body, ceo),
      400,
      'invalid_request',
    );
    expect(left()).toBe(1);
  });

  it('gets an error for an old preview, and can then delete it', async () => {
    const old = await request({ digest: 'f'.repeat(64) });
    await expectError(
      await office.post(DELETION_PATH, old, ceo),
      409,
      'outdated',
    );
    const response = await office.post(DELETION_PATH, await request(), ceo);
    expect(response.status).toBe(204);
    expect(left()).toBe(0);
    await expectError(
      await office.post(DELETION_PREVIEW_PATH, task(id), ceo),
      404,
      'not_found',
    );
  });

  it('must still be signed in when the password is checked', async () => {
    const body = {
      target: { type: 'profile', agentId: WILL, version: null },
      digest: 'any',
      deleteFiles: false,
      password: PASSWORD,
    };
    const asked = office.post(DELETION_PATH, body, ceo);
    await office.post(LOGOUT_PATH, {}, ceo);
    expect((await asked).status).toBe(401);
    expect((await fetch(office.baseUrl + SESSION_PATH)).status).toBe(200);
  });
});

it('a new start reads what is left', async () => {
  const storage = openTestStorage();
  const work = openOffice({ storage });
  const { id } = await mission(work);
  remove(work, task(id));
  expect(createRoster(storage).all()).toHaveLength(7);
  const audit = createAudit({ storage });
  expect(() => {
    audit.start();
  }).not.toThrow();
  expect(openOffice({ storage }).tasks.list()).toEqual([]);
});
