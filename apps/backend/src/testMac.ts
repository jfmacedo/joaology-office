// The office as a real process that a test starts, stops and kills, with a
// stand-in for Ollama. Only temporary folders, invented keys and synthetic data.
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  EVENTS_PATH,
  isLiveEvent,
  type BackupOverview,
  type Conversation,
  type ConversationSummary,
  type FileList,
  type LiveEvent,
  type MemoryList,
  type Task,
  type TaskDetails,
} from '@office/shared';
import { afterAll, beforeAll, expect, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createAudit } from './audit/audit.ts';
import { HOST } from './config.ts';
import { openDatabase } from './storage/database.ts';
import { createKeyFile } from './testKeys.ts';
import { credentials, ORIGIN, PASSWORD } from './testing.ts';

export const SOPHIE = 'agent-01';
export const WILL = 'agent-02';
/** In every private text, so that it would be found if it were readable. */
export const MARK = 'Zephyrine';
/** What a file says that only the right employee may read. */
export const SECRET = `${MARK} confidential log`;
const MODEL = 'synthetic:1';
const PROGRAM = fileURLToPath(new URL('testProcess.ts', import.meta.url));
/** Longer than the time between two savings of an answer. */
const SAVED_AFTER = 2_100;

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/** Stands in for Ollama, and remembers every request that it gets. */
export async function createModel() {
  const requests: string[] = [];
  const open = new Set<ServerResponse>();
  let holding = false;
  let last = `${MARK} end`;
  let planned: readonly object[] | undefined;
  const line = (value: object) => `${JSON.stringify(value)}\n`;
  const say = (content: string) => line({ message: { content } });
  const finish = (response: ServerResponse) => {
    open.delete(response);
    response.end(say(last) + line({ done: true, done_reason: 'stop' }));
  };
  const server = createServer((request, response) => {
    if (request.url === '/api/tags') {
      response.end(line({ models: [{ name: MODEL, digest: 'synthetic' }] }));
      return;
    }
    if (request.url === '/api/version') {
      response.end(line({ version: 'synthetic' }));
      return;
    }
    let body = '';
    request.on('data', (data: Buffer) => (body += data.toString()));
    request.on('end', () => {
      requests.push(body);
      // Whoever wants a form is planning.
      if (body.includes('"format"') && !holding) {
        const part = (employee: string, index: number) => ({
          number: index + 1,
          employee,
          title: `${MARK} part of ${employee}`,
          description: `${MARK} write a text`,
          // The second one builds on the first.
          uses_results_of: employee === 'Julia' ? [1] : [],
        });
        const plan = {
          questions: [],
          parts: planned ?? ['Will', 'Julia'].map(part),
        };
        response.end(
          say(JSON.stringify(plan)) + line({ done: true, done_reason: 'stop' }),
        );
        return;
      }
      response.write(say(`${MARK} begin `));
      if (!holding) {
        finish(response);
        return;
      }
      open.add(response);
      const timer = setTimeout(() => {
        response.write(say('middle '));
      }, SAVED_AFTER);
      response.on('close', () => {
        clearTimeout(timer);
        open.delete(response);
      });
    });
  });
  server.listen(0, HOST);
  await once(server, 'listening');
  leftovers.push(() => {
    server.close();
    server.closeAllConnections();
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://${HOST}:${String(port)}`,
    requests,
    /** How many answers are not finished and still wanted. */
    open: () => open.size,
    /** From now on answers end with this. */
    answer: (text: string) => void (last = text),
    /** From now on every plan has these parts. */
    plan: (parts: readonly object[]) => void (planned = parts),
    /** From now on answers stay unfinished. */
    hold: () => void (holding = true),
    release() {
      holding = false;
      for (const response of open) finish(response);
    },
  };
}

export type Model = Awaited<ReturnType<typeof createModel>>;

async function freePort(): Promise<number> {
  const server = createServer().listen(0, HOST);
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, 'close');
  return port;
}

let root: string;
/** Whatever a failed test has left open. */
const leftovers: (() => void)[] = [];
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'office-test-'));
});
afterAll(() => {
  for (const end of leftovers) end();
  rmSync(root, { recursive: true });
});

/** One Mac with an office: its private folder, its keys and its process. */
export async function createMac(model: Model) {
  const base = join(root, randomUUID());
  const keys = `${base}-keys.json`;
  const port = await freePort();
  const address = `http://${HOST}:${String(port)}`;
  let child: ChildProcess | undefined;
  let output = '';
  let ceo: Record<string, string> = {};

  mkdirSync(base, { recursive: true });
  writeFileSync(
    join(base, 'ai-settings.json'),
    JSON.stringify({
      providers: {
        local: { type: 'ollama', url: model.url },
      },
      models: { standard: { provider: 'local', name: MODEL } },
    }),
  );

  const launch = () => {
    const started = spawn(
      process.execPath,
      [
        '--disable-warning=ExperimentalWarning',
        PROGRAM,
        String(port),
        ORIGIN,
        keys,
      ],
      {
        env: { ...process.env, OFFICE_DATA_DIR: base },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    leftovers.push(() => void started.kill('SIGKILL'));
    const add = (data: Buffer) => (output += data.toString());
    started.stdout.on('data', add);
    started.stderr.on('data', add);
    return started;
  };
  const isUp = () =>
    fetch(`${address}/api/health`).then(
      ({ ok }) => ok,
      () => false,
    );
  const untilUp = async () => {
    for (let count = 0; count < 400; count++) {
      if (await isUp()) return;
      if (child?.exitCode != null) break;
      await wait(25);
    }
    throw new Error(`The office doesn't start: ${output}`);
  };
  const start = async () => {
    child = launch();
    await untilUp();
  };
  const end = async (signal: 'SIGTERM' | 'SIGKILL') => {
    if (!child) return;
    const ended = once(child, 'exit');
    child.kill(signal);
    await ended;
    child = undefined;
  };

  const call = (
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) =>
    fetch(address + path, {
      method,
      headers: {
        origin: ORIGIN,
        'content-type': 'application/json',
        ...ceo,
        ...headers,
      },
      ...(body !== undefined && {
        body: Buffer.isBuffer(body)
          ? new Uint8Array(body)
          : JSON.stringify(body),
      }),
    });
  const json = async <Value>(path: string) => {
    const response = await call('GET', path);
    if (!response.ok) throw new Error(`${path}: ${String(response.status)}`);
    return (await response.json()) as Value;
  };
  const send = async (method: string, path: string, body?: unknown) => {
    const response = await call(method, path, body);
    if (!response.ok) {
      throw new Error(`${method} ${path}: ${await response.text()}`);
    }
  };
  const addFile = (details: object, content: string) =>
    call('POST', '/api/files', Buffer.from(content), {
      'content-type': 'application/octet-stream',
      'x-file-details': encodeURIComponent(JSON.stringify(details)),
    });
  const turnOf = async (id: string) =>
    (await json<Conversation>(`/api/conversations/${id}`)).turns.at(-1);
  const taskOf = async (id: string) =>
    (await json<TaskDetails>(`/api/tasks/${id}`)).task;

  /** With the latest code that the terminal shows. */
  const choosePassword = async () => {
    ceo = await credentials(
      await call('POST', '/api/auth/setup', {
        setupCode: [...output.matchAll(/Setup code: (\S+)/g)].at(-1)?.[1],
        password: PASSWORD,
      }),
    );
  };

  /** Everything that the CEO can find in the office. */
  const look = async () => {
    const [agents, tasks, memories, files, conversations] = await Promise.all([
      json<unknown>('/api/agents'),
      json<{ tasks: Task[] }>('/api/tasks'),
      json<MemoryList>('/api/memories'),
      json<FileList>('/api/files'),
      json<ConversationSummary[]>('/api/conversations'),
    ]);
    const each = <One extends { id: string }, Result>(
      list: readonly One[],
      read: (id: string) => Promise<Result>,
    ) => Promise.all(list.map(({ id }) => read(id)));
    return {
      agents,
      tasks: await each(tasks.tasks, (id) =>
        json<TaskDetails>(`/api/tasks/${id}`),
      ),
      memories,
      files,
      contents: await each(files.files, async (id) => {
        const content = await call('GET', `/api/files/${id}/content`);
        return createHash('sha256')
          .update(Buffer.from(await content.arrayBuffer()))
          .digest('hex');
      }),
      conversations: await each(conversations, async (id) => {
        const saved = await json<Conversation>(`/api/conversations/${id}`);
        // Whether the AI answers now isn't stored.
        return { ...saved, ai: null };
      }),
      settings: await json<{ values: unknown }>('/api/interface-settings'),
    };
  };

  return {
    base,
    keys,
    address,
    port,
    call,
    json,
    send,
    addFile,
    turnOf,
    taskOf,
    look,
    start,
    untilUp,
    launch,
    isUp,
    output: () => output,
    cookie: () => ceo.cookie ?? '',
    stop: () => end('SIGTERM'),
    kill: () => end('SIGKILL'),
    /** It hangs, but still has its port. */
    freeze: () => child?.kill('SIGSTOP'),
    thaw: () => child?.kill('SIGCONT'),
    /** From now on this is the session. */
    use: (session: Record<string, string>) => void (ceo = session),
    choosePassword,
    async setUp() {
      await choosePassword();
      // Otherwise one could begin in the middle of a test.
      await send('PUT', '/api/backups/settings', {
        automatic: false,
        frequency: 'daily',
        keepDaily: 7,
        keepWeekly: 4,
        destination: null,
      });
    },
    async signIn() {
      ceo = {};
      ceo = await credentials(
        await call('POST', '/api/auth/login', { password: PASSWORD }),
      );
    },
    async backUp() {
      await send('POST', '/api/backups', {});
      return vi.waitFor(async () => {
        const { job, backups } = await json<BackupOverview>('/api/backups');
        expect(job).toBeNull();
        return backups[0]!;
      }, 10_000);
    },
  };
}
export type Mac = Awaited<ReturnType<typeof createMac>>;

/** The audit log of an office that is not running. It must be complete. */
export function auditOf(mac: Mac) {
  const store = createKeyFile(mac.keys);
  const storage = openDatabase(join(mac.base, 'database'), store);
  try {
    const audit = createAudit({ storage });
    expect(audit.damage()).toEqual({
      changed: 0,
      missing: 0,
      foreign: 0,
      marker: false,
    });
    const entries = audit.entries();
    expect(JSON.stringify(entries)).not.toContain(MARK);
    expect(JSON.stringify(entries)).not.toContain(PASSWORD);
    return entries.map(({ event }) => event.type);
  } finally {
    storage.database.close();
  }
}

export const untilTask = (mac: Mac, id: string, state: string) =>
  vi.waitFor(async () => {
    expect((await mac.taskOf(id)).state).toBe(state);
  }, 10_000);
/** Nothing private can be read in any file, or in what the terminal shows. */
export function expectNothingReadable({ base, output }: Mac): void {
  const files = readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
  expect(files.some((file) => file.endsWith('office.db'))).toBe(true);
  for (const file of files) {
    expect(readFileSync(file).includes(MARK), file).toBe(false);
  }
  expect(output()).not.toContain(MARK);
}

/** Connects like a page. Returns what it hears, with the snapshot first. */
export async function listen(mac: Mac) {
  const heard: LiveEvent[] = [];
  const socket = new WebSocket(
    mac.address.replace('http', 'ws') + EVENTS_PATH,
    { headers: { origin: ORIGIN, cookie: mac.cookie() } },
  );
  const closed = once(socket, 'close');
  socket.on('error', () => undefined);
  socket.on('message', (data: Buffer) => {
    const event: unknown = JSON.parse(data.toString());
    if (isLiveEvent(event)) heard.push(event);
  });
  await vi.waitFor(() => {
    expect(heard).not.toHaveLength(0);
  }, 5_000);
  return Object.assign(heard, {
    closed,
    close: () => {
      socket.close();
    },
  });
}

/** An office that is set up, and its model. */
export async function openOffice() {
  const model = await createModel();
  const mac = await createMac(model);
  await mac.start();
  await mac.setUp();
  return { model, mac };
}

export async function addFile(mac: Mac, area: string, content = SECRET) {
  const id = randomUUID();
  const details = {
    id,
    path: `${MARK} ${area}.txt`,
    area,
    agentId: null,
    taskIds: [],
  };
  expect((await mac.addFile(details, content)).status).toBeLessThan(300);
  return id;
}

export const taskFor = (assigneeId: string, files: string[] = []) => ({
  id: randomUUID(),
  title: `${MARK} task`,
  description: '',
  assigneeId,
  priority: 'high',
  dueAt: null,
  language: 'en-GB',
  start: true,
  ...(files.length > 0 && { files }),
});
