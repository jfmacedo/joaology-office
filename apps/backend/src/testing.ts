// Helpers for tests. Everything is synthetic. Only files are written to disk, in a
// temporary folder.
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CSRF_HEADER, SETUP_PATH, type SessionState } from '@office/shared';
import { expect } from 'vitest';
import { createRoster } from './agents/roster.ts';
import { createAi } from './ai/ai.ts';
import { createAudit } from './audit/audit.ts';
import { readSettings } from './ai/settings.ts';
import { createAuth } from './auth/auth.ts';
import { HOST } from './config.ts';
import { createVault } from './files/vault.ts';
import { createOfficeServer, type OfficeOptions } from './server.ts';
import { createPauseMemory } from './supervision/pauseFile.ts';
import { createCipher, createKey } from './storage/cipher.ts';
import { openMemoryDatabase, type Storage } from './storage/database.ts';

export const ORIGIN = 'http://127.0.0.1:5173';
export const PASSWORD = 'synthetic test phrase';

/** No test may depend on a real model. */
export const MOCK_SETTINGS = readSettings({
  providers: { test: { type: 'mock' } },
  models: { standard: { provider: 'test', name: 'mock:1' } },
});

/** What invented answers say about themselves. */
export const TEST_ORIGIN = {
  provider: 'test',
  model: 'test:1',
  simulated: true,
};

/** An empty database in memory, with a key that exists only here. */
export function openTestStorage(): Storage {
  const cipher = createCipher('test', createKey());
  return { database: openMemoryDatabase(cipher), cipher };
}

/** An office whose clock can be moved. */
export async function startTestOffice({
  checkInterval = 20,
  ai = createAi(MOCK_SETTINGS),
  abandonedAfter = 50,
  pauseStore = createPauseMemory(),
  storage = openTestStorage(),
  backups,
}: Partial<
  Pick<
    OfficeOptions,
    | 'checkInterval'
    | 'ai'
    | 'abandonedAfter'
    | 'pauseStore'
    | 'storage'
    | 'backups'
  >
> = {}) {
  const { database } = storage;
  const filesFolder = mkdtempSync(join(tmpdir(), 'office-test-'));
  const clock = { now: Date.UTC(2030, 0, 1) };
  const codes: string[] = [];
  const auth = createAuth({
    database,
    onSetupCode: (code) => codes.push(code),
    now: () => clock.now,
  });
  const problems: string[] = [];
  const audit = createAudit({
    storage,
    now: () => clock.now,
    onProblem: (problem) => problems.push(problem),
  });
  const roster = createRoster(storage, { now: () => clock.now, audit });
  const office = createOfficeServer({
    auth,
    roster,
    storage,
    audit,
    vault: createVault(filesFolder, storage.cipher),
    ai,
    trustedOrigins: [ORIGIN],
    checkInterval,
    abandonedAfter,
    pauseStore,
    ...(backups && { backups }),
  });
  office.server.listen(0, HOST);
  await once(office.server, 'listening');
  const { port } = office.server.address() as AddressInfo;
  const baseUrl = `http://${HOST}:${port}`;

  const post = (
    path: string,
    body: unknown,
    headers: Record<string, string> = {},
  ) =>
    fetch(baseUrl + path, {
      method: 'POST',
      headers: {
        origin: ORIGIN,
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
    });

  return {
    auth,
    audit,
    auditProblems: problems,
    roster,
    database,
    filesFolder,
    clock,
    codes,
    port,
    baseUrl,
    post,
    /** Chooses the password, and returns what a browser would send. */
    async setUp() {
      auth.needsSetup();
      const response = await post(SETUP_PATH, {
        setupCode: codes.at(-1),
        password: PASSWORD,
      });
      return credentials(response);
    },
    async stop() {
      const closed = once(office.server, 'close');
      office.close();
      office.server.closeAllConnections();
      await closed;
      await office.settled();
      database.close();
      rmSync(filesFolder, { recursive: true });
    },
  };
}

/** The cookie and the CSRF token of a new session. */
export async function credentials(response: Response) {
  const state = (await response.json()) as SessionState;
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  if (state.status !== 'signed_in' || !cookie) {
    throw new Error('Not signed in');
  }
  return { cookie, [CSRF_HEADER]: state.csrfToken };
}

export async function expectError(
  response: Response,
  status: number,
  error: string,
) {
  expect(await response.json()).toMatchObject({ error });
  expect(response.status).toBe(status);
}
