import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import {
  FILE_DETAILS_HEADER,
  FILES_PATH,
  LARGEST_FILE,
  type FileList,
  type OfficeFile,
} from '@office/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expectError, ORIGIN, startTestOffice } from '../testing.ts';

let office: Awaited<ReturnType<typeof startTestOffice>>;
let ceo: Record<string, string>;
// One for all, because choosing a password is slow on purpose.
beforeAll(async () => {
  office = await startTestOffice();
  ceo = await office.setUp();
});
afterAll(() => office.stop());

const details = (change: object = {}) => ({
  id: randomUUID(),
  path: `${randomUUID()}.txt`,
  area: 'ceo-private',
  agentId: null,
  taskIds: [],
  ...change,
});

const send = (
  given: unknown,
  body: string | Uint8Array<ArrayBuffer> = 'synthetic',
  headers: Record<string, string> = ceo,
) =>
  fetch(office.baseUrl + FILES_PATH, {
    method: 'POST',
    headers: {
      origin: ORIGIN,
      'content-type': 'application/octet-stream',
      [FILE_DETAILS_HEADER]: encodeURIComponent(JSON.stringify(given)),
      ...headers,
    },
    body,
  });

const call = (method: string, path: string, body?: unknown, headers = ceo) =>
  fetch(office.baseUrl + FILES_PATH + path, {
    method,
    headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

const add = async (change: object = {}) =>
  (await (await send(details(change))).json()) as OfficeFile;

describe('the files of the CEO', () => {
  it('are added, listed, changed, read and deleted', async () => {
    const file = await add({ path: 'Ano/Olá.txt' });
    const { files } = (await (await call('GET', '')).json()) as FileList;
    expect(files.find(({ id }) => id === file.id)).toMatchObject({
      path: 'Ano/Olá.txt',
      size: 9,
    });
    const changed = await call('PATCH', `/${file.id}`, {
      version: file.version,
      path: 'New.txt',
      area: 'own-workspace',
      agentId: 'agent-02',
      taskIds: [],
    });
    expect(await changed.json()).toMatchObject({ path: 'New.txt', version: 2 });
    const content = await call('GET', `/${file.id}/content`);
    expect(await content.text()).toBe('synthetic');
    expect((await call('DELETE', `/${file.id}`)).status).toBe(204);
    await expectError(
      await call('GET', `/${file.id}/content`),
      404,
      'not_found',
    );
  });

  it('are only ever sent as something to save', async () => {
    const { id } = await add();
    const { headers } = await call('GET', `/${id}/content`);
    expect(headers.get('content-type')).toBe('application/octet-stream');
    expect(headers.get('content-disposition')).toBe('attachment');
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('content-security-policy')).toContain('sandbox');
    expect(headers.get('cache-control')).toBe('no-store');
  });

  it('need a session, the origin and the CSRF token', async () => {
    const { id } = await add();
    const { cookie = '' } = ceo;
    const before = readdirSync(office.filesFolder);
    for (const path of ['', `/${id}/content`]) {
      const response = await call('GET', path, undefined, {});
      await expectError(response, 401, 'not_authenticated');
    }
    await expectError(await send(details(), 'x', {}), 401, 'not_authenticated');
    await expectError(
      await send(details(), 'x', { cookie }),
      403,
      'csrf_failed',
    );
    await expectError(
      await call('DELETE', `/${id}`, undefined, { cookie }),
      403,
      'csrf_failed',
    );
    const foreign = { ...ceo, origin: 'https://example.com' };
    await expectError(
      await send(details(), 'x', foreign),
      403,
      'forbidden_origin',
    );
    await expectError(
      await call('GET', `/${id}/content`, undefined, {
        ...ceo,
        'sec-fetch-site': 'cross-site',
      }),
      403,
      'forbidden_origin',
    );
    expect(readdirSync(office.filesFolder)).toEqual(before);
  });

  it.each([
    '../secret.txt',
    'a/../../secret.txt',
    '/etc/secret.txt',
    '..\\secret.txt',
    '%2e%2e/secret.txt',
    '.env.txt',
    'a//b.txt',
    'a\0.txt',
    'a\u202etxt.pdf',
    ' a.txt',
    `${'a'.repeat(300)}.txt`,
  ])('refuse the path %j', async (path) => {
    await expectError(await send(details({ path })), 400, 'invalid_request');
    const { id, version } = await add();
    await expectError(
      await call('PATCH', `/${id}`, {
        version,
        path,
        area: 'ceo-private',
        agentId: null,
        taskIds: [],
      }),
      400,
      'invalid_request',
    );
  });

  it.each([
    ['nothing', undefined],
    ['an unknown part', details({ generated: true })],
    ['an invented origin', details({ origin: 'generated' })],
    ['an unknown area', details({ area: 'everything' })],
    ['a wrong ID', details({ id: '../x' })],
    ['a wrong task', details({ taskIds: ['1'] })],
    ['too many tasks', details({ taskIds: Array(51).fill(randomUUID()) })],
  ])('refuse %s', async (_what, given) => {
    await expectError(await send(given), 400, 'invalid_request');
  });

  it('refuse a header or a content that can not be read', async () => {
    const broken = { ...ceo, [FILE_DETAILS_HEADER]: '%' };
    await expectError(
      await send(details(), 'x', broken),
      400,
      'invalid_request',
    );
    const json = { ...ceo, 'content-type': 'application/json' };
    await expectError(
      await send(details(), '{}', json),
      400,
      'invalid_request',
    );
    await expectError(
      await send(details({ path: 'a.html' })),
      415,
      'unsupported_file',
    );
  });

  it('can be as large as allowed and not larger', async () => {
    const largest = new Uint8Array(LARGEST_FILE).fill(97);
    expect((await send(details(), largest)).status).toBe(200);
    const before = readdirSync(office.filesFolder);
    const larger = new Uint8Array(LARGEST_FILE + 1).fill(97);
    await expectError(
      await send(details({ path: 'b.txt' }), larger),
      413,
      'file_too_large',
    );
    expect(readdirSync(office.filesFolder)).toEqual(before);
  });

  it('take a result only from a task that has one', async () => {
    const request = {
      id: randomUUID(),
      taskId: randomUUID(),
      attempt: 1,
      path: 'Result.md',
    };
    await expectError(
      await call('POST', '/from-task', request),
      404,
      'not_found',
    );
    await expectError(
      await call('POST', '/from-task', { ...request, text: 'invented' }),
      400,
      'invalid_request',
    );
  });
});
