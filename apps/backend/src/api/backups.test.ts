import { BACKUPS_PATH, INTERFACE_SETTINGS_PATH } from '@office/shared';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDatabase } from '../storage/database.ts';
import { createKeyMemory } from '../storage/keychain.ts';
import { expectError, ORIGIN, PASSWORD, startTestOffice } from '../testing.ts';

let base: string;
let office: Awaited<ReturnType<typeof startTestOffice>>;
let ceo: Record<string, string>;
let restarts = 0;
// One for all, because choosing a password is slow on purpose.
beforeAll(async () => {
  base = mkdtempSync(join(tmpdir(), 'office-test-'));
  for (const name of ['database', 'files']) mkdirSync(join(base, name));
  const store = createKeyMemory();
  office = await startTestOffice({
    storage: openDatabase(join(base, 'database'), store),
    backups: { base, store, restart: () => restarts++ },
  });
  ceo = await office.setUp();
});
afterAll(async () => {
  await office.stop();
  rmSync(base, { recursive: true });
});

const call = (
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = ceo,
) =>
  fetch(office.baseUrl + path, {
    method,
    headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
interface List {
  job: string | null;
  backups: { id: string }[];
}
const list = async () =>
  (await (await call('GET', BACKUPS_PATH)).json()) as List;
const SETTINGS = {
  // Otherwise one could begin in the middle of a test.
  automatic: false,
  frequency: 'daily',
  keepDaily: 7,
  keepWeekly: 4,
  destination: null,
};

describe('the backups', () => {
  it('need a session, the origin and the CSRF token', async () => {
    const { cookie = '' } = ceo;
    await expectError(
      await call('GET', BACKUPS_PATH, undefined, {}),
      401,
      'not_authenticated',
    );
    for (const [method, path, body] of [
      ['POST', '', {}],
      ['PUT', '/settings', SETTINGS],
      ['POST', '/one/verify', {}],
      ['POST', '/one/test', {}],
      ['POST', '/one/restore', { password: PASSWORD }],
      ['DELETE', '/one', undefined],
    ] as const) {
      const url = BACKUPS_PATH + path;
      await expectError(
        await call(method, url, body, {}),
        401,
        'not_authenticated',
      );
      await expectError(
        await call(method, url, body, { cookie }),
        403,
        'csrf_failed',
      );
      await expectError(
        await call(method, url, body, {
          ...ceo,
          origin: 'https://example.com',
        }),
        403,
        'forbidden_origin',
      );
    }
    expect(await list()).toMatchObject({ backups: [], job: null });
  });

  it('have settings with limits', async () => {
    const save = (change: object) =>
      call('PUT', `${BACKUPS_PATH}/settings`, { ...SETTINGS, ...change });
    for (const change of [
      { keepDaily: 0 },
      { keepDaily: 1.5 },
      { keepWeekly: 53 },
      { frequency: 'hourly' },
      { automatic: 'yes' },
      { destination: '' },
      { destination: 1 },
      { more: true },
    ]) {
      await expectError(await save(change), 400, 'invalid_request');
    }
    await expectError(
      await save({ destination: '/synthetic/missing' }),
      409,
      'folder_missing',
    );
    await expectError(await save({ destination: base }), 409, 'folder_refused');
    expect((await save({ keepDaily: 3 })).status).toBe(204);
    expect(await list()).toMatchObject({
      settings: { keepDaily: 3, keepWeekly: 4 },
    });
  });

  it('are made, checked, restored with the password and deleted', async () => {
    expect((await call('POST', BACKUPS_PATH, {})).status).toBe(202);
    let all = await list();
    while (all.job) all = await list();
    const id = `${BACKUPS_PATH}/${all.backups[0]!.id}`;
    expect((await call('POST', `${id}/verify`, {})).status).toBe(204);
    expect((await call('POST', `${id}/test`, {})).status).toBe(204);
    expect(await list()).toHaveProperty('history.0.type', 'tested');
    await expectError(
      await call('POST', `${id}/restore`, {}),
      400,
      'invalid_request',
    );
    await expectError(
      await call('POST', `${id}/restore`, { password: 'synthetic wrong' }),
      401,
      'invalid_password',
    );
    expect(restarts).toBe(0);
    expect((await call('DELETE', id)).status).toBe(204);
    await expectError(await call('DELETE', id), 404, 'not_found');
    expect((await call('POST', BACKUPS_PATH, {})).status).toBe(202);
    all = await list();
    while (all.job) all = await list();
    const next = `${BACKUPS_PATH}/${all.backups[0]!.id}`;
    const restored = await call('POST', `${next}/restore`, {
      password: PASSWORD,
    });
    expect(restored.status).toBe(202);
    expect(restarts).toBe(1);
  });
});

describe('the settings of the interface', () => {
  const put = (body: string, headers = ceo) =>
    fetch(office.baseUrl + INTERFACE_SETTINGS_PATH, {
      method: 'PUT',
      headers: { origin: ORIGIN, 'content-type': 'text/plain', ...headers },
      body,
    });
  const get = async () =>
    await (await call('GET', INTERFACE_SETTINGS_PATH)).json();

  it('are kept encrypted, with room for a logo', async () => {
    expect(await get()).toEqual({ values: null, restored: false });
    const values = { 'office.brand': `Synthetic ${'x'.repeat(200_000)}` };
    expect((await put(JSON.stringify(values))).status).toBe(204);
    expect(await get()).toEqual({ values, restored: false });
    const row = office.database
      .prepare('SELECT content FROM interface_settings')
      .get();
    expect(Buffer.from(row?.content as Uint8Array).includes('Synthetic')).toBe(
      false,
    );
  });

  it('refuse anything else', async () => {
    for (const body of ['', '[]', '{"other":"x"}', '{"office.brand":1}']) {
      await expectError(await put(body), 400, 'invalid_request');
    }
    await expectError(await put('x'.repeat(300_001)), 400, 'invalid_request');
    await expectError(
      await put('{}', { cookie: ceo.cookie ?? '' }),
      403,
      'csrf_failed',
    );
  });
});
