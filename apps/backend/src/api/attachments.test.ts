// Files for employees, as the browser attaches them. Synthetic data only.
import { randomUUID } from 'node:crypto';
import {
  CHAT_PATH,
  FILE_DETAILS_HEADER,
  FILES_PATH,
  isTaskDetails,
  TASKS_PATH,
  type Conversation,
  type OfficeFile,
  type Task,
} from '@office/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectError, ORIGIN, startTestOffice } from '../testing.ts';

const SOPHIE = 'agent-01';
const WILL = 'agent-02';

let office: Awaited<ReturnType<typeof startTestOffice>>;
let ceo: Record<string, string>;
// One for all, because choosing a password is slow on purpose.
beforeAll(async () => {
  office = await startTestOffice();
  ceo = await office.setUp();
});
afterAll(() => office.stop());

const call = (method: string, path: string, body?: unknown, headers = ceo) =>
  fetch(office.baseUrl + path, {
    method,
    headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

async function addFile(change: object = {}, body = 'Synthetic rent') {
  const details = {
    id: randomUUID(),
    path: `${randomUUID()}.txt`,
    area: 'finance-documents',
    agentId: null,
    taskIds: [],
    ...change,
  };
  const response = await fetch(office.baseUrl + FILES_PATH, {
    method: 'POST',
    headers: {
      origin: ORIGIN,
      'content-type': 'application/octet-stream',
      [FILE_DETAILS_HEADER]: encodeURIComponent(JSON.stringify(details)),
      ...ceo,
    },
    body,
  });
  expect(response.ok).toBe(true);
  return ((await response.json()) as OfficeFile).id;
}

const newTask = (files: unknown, change: object = {}) => ({
  id: randomUUID(),
  title: 'Look at the rent',
  description: '',
  assigneeId: WILL,
  priority: 'medium',
  dueAt: null,
  language: 'en-GB',
  start: false,
  files,
  ...change,
});
async function newConversation(agentId = WILL) {
  const id = randomUUID();
  expect((await call('POST', CHAT_PATH, { id, agentId })).ok).toBe(true);
  return `${CHAT_PATH}/${id}`;
}
const message = (files: unknown) => ({
  text: 'How much is it?',
  language: 'en-GB',
  after: 0,
  files,
});

describe('attached files', () => {
  it.each<[string, (id: string) => unknown]>([
    ['four files', () => [1, 2, 3, 4].map(() => randomUUID())],
    ['the same file twice', (id) => [id, id]],
    ['a path', () => ['../office.db']],
    ['an absolute path', () => ['/etc/passwd']],
    ['an address', () => ['https://example.com/a.txt']],
    ['no list', (id) => id],
    ['an object', (id) => [{ id }]],
    ['nothing in the list', () => [null]],
  ])('are refused as %s', async (_, make) => {
    const files = make(await addFile());
    await expectError(
      await call('POST', TASKS_PATH, newTask(files)),
      400,
      'invalid_request',
    );
    const path = await newConversation();
    await expectError(
      await call('POST', `${path}/messages`, message(files)),
      400,
      'invalid_request',
    );
  });

  it('are refused for an employee without the permission', async () => {
    const privateFile = await addFile({ area: 'ceo-private' });
    for (const [agentId, id] of [
      [SOPHIE, await addFile()],
      [WILL, privateFile],
      [WILL, randomUUID()],
    ] as const) {
      await expectError(
        await call('POST', TASKS_PATH, newTask([id], { assigneeId: agentId })),
        409,
        'no_access',
      );
      const path = await newConversation(agentId);
      await expectError(
        await call('POST', `${path}/messages`, message([id])),
        409,
        'no_access',
      );
    }
  });

  it('are kept with a task, and can be changed and taken away', async () => {
    const [one, two] = [await addFile(), await addFile()];
    const given = newTask([one, two]);
    const added = (await (
      await call('POST', TASKS_PATH, given)
    ).json()) as Task;
    expect(added.files).toEqual([one, two]);
    const edit = async (version: number, files?: string[]) => {
      const { id, title, description, assigneeId, priority, dueAt } = given;
      const response = await call('PATCH', `${TASKS_PATH}/${id}`, {
        title,
        description,
        assigneeId,
        priority,
        dueAt,
        version,
        ...(files && { files }),
      });
      return (await response.json()) as Task;
    };
    // Nothing said about them.
    const same = await edit(added.version);
    expect(same.files).toEqual([one, two]);
    const fewer = await edit(same.version, [two]);
    expect(fewer.files).toEqual([two]);
    expect((await edit(fewer.version, [])).files).toBeUndefined();
    const details: unknown = await (
      await call('GET', `${TASKS_PATH}/${given.id}`)
    ).json();
    expect(isTaskDetails(details)).toBe(true);
  });

  it('are named with the message, and never with their words', async () => {
    const file = await addFile();
    const path = await newConversation();
    const sent = await call('POST', `${path}/messages`, message([file]));
    expect(sent.ok).toBe(true);
    const text = await (await call('GET', path)).text();
    expect(text).not.toContain('Synthetic rent');
    const { turns } = JSON.parse(text) as Conversation;
    expect(turns[0]?.files?.map(({ id }) => id)).toEqual([file]);
  });

  it('need the session and the CSRF token', async () => {
    const { cookie = '' } = ceo;
    const given = newTask([await addFile()]);
    await expectError(
      await call('POST', TASKS_PATH, given, {}),
      401,
      'not_authenticated',
    );
    await expectError(
      await call('POST', TASKS_PATH, given, { cookie }),
      403,
      'csrf_failed',
    );
  });
});
