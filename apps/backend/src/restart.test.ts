// The whole office with everything in it, as a real process that is stopped,
// killed, restored and started again. Everything in it is synthetic.
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  cpSync,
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
  APPROVALS_PATH,
  EVENTS_PATH,
  isLiveEvent,
  LOGOUT_PATH,
  PAUSE_PATH,
  type BackupOverview,
  type Conversation,
  type ConversationSummary,
  type FileList,
  type LiveEvent,
  type MemoryList,
  type Task,
  type TaskDetails,
} from '@office/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createAudit } from './audit/audit.ts';
import { prepareRestore, replaceData } from './backups/restore.ts';
import { HOST } from './config.ts';
import { openDatabase } from './storage/database.ts';
import { createRecoveryKey, saveRecoveryKey } from './storage/keys.ts';
import { createKeyFile } from './testKeys.ts';
import { credentials, ORIGIN, PASSWORD } from './testing.ts';

const SOPHIE = 'agent-01';
const WILL = 'agent-02';
/** In every private text, so that it would be found if it were readable. */
const MARK = 'Zephyrine';
const MODEL = 'synthetic:1';
const PROGRAM = fileURLToPath(new URL('testProcess.ts', import.meta.url));
/** Longer than the time between two savings of an answer. */
const SAVED_AFTER = 2_100;

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/** Stands in for Ollama, and remembers every request that it gets. */
async function createModel() {
  const requests: string[] = [];
  const open = new Set<ServerResponse>();
  let holding = false;
  const line = (value: object) => `${JSON.stringify(value)}\n`;
  const say = (content: string) => line({ message: { content } });
  const finish = (response: ServerResponse) => {
    open.delete(response);
    response.end(
      say(`${MARK} end`) + line({ done: true, done_reason: 'stop' }),
    );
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
        const plan = { questions: [], parts: ['Will', 'Julia'].map(part) };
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
    /** From now on answers stay unfinished. */
    hold: () => void (holding = true),
    release() {
      holding = false;
      for (const response of open) finish(response);
    },
  };
}

type Model = Awaited<ReturnType<typeof createModel>>;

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
async function createMac(model: Model) {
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
    async setUp() {
      ceo = await credentials(
        await call('POST', '/api/auth/setup', {
          setupCode: /Setup code: (\S+)/.exec(output)?.[1],
          password: PASSWORD,
        }),
      );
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
type Mac = Awaited<ReturnType<typeof createMac>>;

/** The audit log of an office that is not running. It must be complete. */
function auditOf(mac: Mac) {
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

/** What a page sends for each kind of thing, so it can be sent again. */
const createThings = () => {
  const task = (assigneeId: string, title: string, start: boolean) => ({
    id: randomUUID(),
    title: `${MARK} ${title}`,
    description: `${MARK} ação, não?`,
    assigneeId,
    priority: 'medium',
    dueAt: null,
    language: 'pt-BR',
    start,
  });
  const memory = (text: string, audience: object) => ({
    id: randomUUID(),
    kind: 'fact',
    text: `${MARK} ${text}`,
    audience,
  });
  const conversation = (agentId: string, title: string) => ({
    id: randomUUID(),
    agentId,
    title: `${MARK} ${title}`,
    context: `${MARK} project of ${title}`,
  });
  return {
    done: task(SOPHIE, 'done', true),
    draft: task(WILL, 'draft', false),
    privateMemory: memory('budget is only for Will', {
      type: 'private',
      agentId: WILL,
    }),
    selectedMemory: memory('budget for the chosen ones', {
      type: 'selected',
      agentIds: [SOPHIE],
      departmentIds: ['finance'],
    }),
    sharedMemory: memory('budget for everyone', { type: 'everyone' }),
    garden: conversation(SOPHIE, 'garden'),
    house: conversation(SOPHIE, 'house'),
    money: conversation(WILL, 'money'),
    file: {
      id: randomUUID(),
      path: `${MARK}/notes.txt`,
      area: 'ceo-private',
      agentId: null,
      taskIds: [],
    },
  };
};
type Things = ReturnType<typeof createThings>;

/** Every request that adds something, with the address it goes to. */
const additions = (mac: Mac, things: Things) => {
  const { done, draft, privateMemory, selectedMemory, sharedMemory } = things;
  const { garden, house, money, file } = things;
  const post = (path: string, body: object) => (change?: object) =>
    mac.call('POST', path, { ...body, ...change });
  return [
    ...[done, draft].map((one) => ({
      add: post('/api/tasks', one),
      other: { title: 'Other' },
    })),
    ...[privateMemory, selectedMemory, sharedMemory].map((one) => ({
      add: post('/api/memories', one),
      other: { text: 'Other' },
    })),
    ...[garden, house, money].map((one) => ({
      add: post('/api/conversations', one),
      other: { agentId: 'agent-03' },
    })),
    {
      add: (change?: object) =>
        mac.addFile({ ...file, ...change }, `${MARK} content`),
      other: { path: 'other.txt' },
    },
  ];
};

/** From a page that has seen everything, unless it says something else. */
const say = async (mac: Mac, id: string, text: string, after?: number) =>
  mac.call('POST', `/api/conversations/${id}/messages`, {
    text: `${MARK} ${text}`,
    language: 'en-GB',
    after: after ?? (await mac.turnOf(id))?.id ?? 0,
  });
const untilAnswered = (mac: Mac, id: string, state = 'complete') =>
  vi.waitFor(async () => {
    expect((await mac.turnOf(id))?.state).toBe(state);
  }, 10_000);
const untilTask = (mac: Mac, id: string, state: string) =>
  vi.waitFor(async () => {
    expect((await mac.taskOf(id)).state).toBe(state);
  }, 10_000);
/** The held answer has reached the disk, at least in part. */
const untilSaved = (mac: Mac, id: string) =>
  vi.waitFor(async () => {
    expect((await mac.turnOf(id))?.answer).toContain('middle');
  }, 10_000);

/** An office with something of every kind. */
async function createOffice() {
  const model = await createModel();
  const mac = await createMac(model);
  await mac.start();
  await mac.setUp();
  const things = createThings();
  for (const { add } of additions(mac, things)) {
    expect((await add()).status).toBeLessThan(300);
  }
  await mac.send('PATCH', `/api/agents/${SOPHIE}`, {
    version: 1,
    personality: `${MARK} and calm`,
    preferredLanguage: 'pt-BR',
  });
  await mac.call(
    'PUT',
    '/api/interface-settings',
    { 'office.brand': MARK },
    { 'content-type': 'text/plain' },
  );
  await untilTask(mac, things.done.id, 'completed');
  for (const [{ id }, text] of [
    [things.garden, 'Which flowers fit the budget?'],
    [things.house, 'Which tiles?'],
    [things.money, 'What is the budget?'],
    [things.garden, 'And trees?'],
  ] as const) {
    expect((await say(mac, id, text)).status).toBe(202);
    await untilAnswered(mac, id);
  }
  return { mac, model, things };
}

/** Nothing private can be read in any file, or in what the terminal shows. */
function expectNothingReadable({ base, output }: Mac): void {
  const files = readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
  expect(files.some((file) => file.endsWith('office.db'))).toBe(true);
  for (const file of files) {
    expect(readFileSync(file).includes(MARK), file).toBe(false);
  }
  expect(output()).not.toContain(MARK);
}

describe.concurrent('an ordinary restart', () => {
  it('changes nothing, and nothing that is sent again is added twice', async () => {
    const { mac, model, things } = await createOffice();
    const before = await mac.look();
    expect(before.tasks).toHaveLength(2);
    expect(before.memories.memories).toHaveLength(3);
    expect(before.conversations).toHaveLength(3);
    expect(before.files.files).toHaveLength(1);
    const asked = model.requests.length;
    await mac.stop();
    expectNothingReadable(mac);

    await mac.start();
    // The CEO is still signed in, and finds everything.
    expect(await mac.look()).toEqual(before);

    // As from a page that has never received its answer, several at once.
    for (const { add, other } of additions(mac, things)) {
      const again = await Promise.all([add(), add(), add()]);
      expect(again.map(({ status }) => status < 300)).toEqual([
        true,
        true,
        true,
      ]);
      // The same ID with something else is refused.
      expect((await add(other)).status).toBe(409);
    }
    // Messages too, also one that was followed by another one since.
    for (const [{ id }, text] of [
      [things.garden, 'Which flowers fit the budget?'],
      [things.money, 'What is the budget?'],
    ] as const) {
      const again = () => say(mac, id, text, 0);
      const answers = await Promise.all([again(), again(), again()]);
      expect(answers.map(({ status }) => status)).toEqual([202, 202, 202]);
      expect((await say(mac, id, 'Something else', 0)).status).toBe(409);
    }
    expect(await mac.look()).toEqual(before);
    expect(model.requests).toHaveLength(asked);

    // An older version can't overwrite what was changed before the restart.
    const change = { version: 1, personality: 'Other' };
    expect(
      (await mac.call('PATCH', `/api/agents/${SOPHIE}`, change)).status,
    ).toBe(409);

    // Private stays private, and each conversation has its own project.
    await say(mac, things.house.id, 'What is the budget?');
    await untilAnswered(mac, things.house.id);
    const request = model.requests.at(-1)!;
    expect(request).toContain('budget for everyone');
    expect(request).toContain('budget for the chosen ones');
    expect(request).toContain('project of house');
    expect(request).toContain('Which tiles?');
    expect(request).toContain('and calm');
    expect(request).not.toMatch(/only for Will|garden|flowers|money/);
    expect(mac.output()).not.toMatch(/could not|can't be read|missing/);
    await mac.stop();
  });

  it('keeps the CEO signed out, and the office paused', async () => {
    const mac = await createMac(await createModel());
    await mac.start();
    await mac.setUp();
    await mac.send('POST', PAUSE_PATH, {});
    await mac.send('POST', LOGOUT_PATH, {});
    await mac.kill();
    await mac.start();
    expect((await mac.call('GET', '/api/tasks')).status).toBe(401);
    // The password was saved, so nobody can choose another one.
    expect(mac.output().match(/Setup code/g)).toHaveLength(1);
    await mac.signIn();
    const [first] = await listen(mac);
    expect(first).toMatchObject({
      type: 'snapshot',
      control: { paused: true },
    });
    await mac.stop();
  });

  it('keeps open requests, and ends what was approved but not used', async () => {
    const mac = await createMac(await createModel());
    await mac.start();
    await mac.setUp();
    const open = async () => {
      const heard = await listen(mac);
      const [first] = heard;
      heard.close();
      if (first?.type !== 'snapshot') throw new Error('No snapshot');
      return first.approvals;
    };
    await mac.send('POST', `${APPROVALS_PATH}/test`, {});
    const [request] = await open();
    await mac.send('POST', `${APPROVALS_PATH}/${request!.id}/decision`, {
      decision: 'approve',
      digest: request!.digest,
    });
    await mac.send('POST', `${APPROVALS_PATH}/test`, {});
    const waiting = await open();
    expect(waiting).toHaveLength(1);
    await mac.kill();
    await mac.start();
    // With the time at which it ends, and every detail.
    expect(await open()).toEqual(waiting);
    await mac.stop();
    expect(auditOf(mac).filter((type) => type.startsWith('approval'))).toEqual([
      'approval-requested',
      'approval-approved',
      'approval-requested',
      'approval-cancelled',
    ]);
  });
});

describe.concurrent('a protected file', () => {
  it('needs a new approval after a forced stop, and is read once for each', async () => {
    const model = await createModel();
    const mac = await createMac(model);
    await mac.start();
    await mac.setUp();
    const fileId = randomUUID();
    const added = await mac.addFile(
      {
        id: fileId,
        path: `${MARK}.txt`,
        area: 'security-logs',
        agentId: null,
        taskIds: [],
      },
      `${MARK} confidential log`,
    );
    expect(added.status).toBeLessThan(300);
    const task = {
      id: randomUUID(),
      title: 'Read the log',
      description: '',
      assigneeId: SOPHIE,
      priority: 'high',
      dueAt: null,
      language: 'en-GB',
      start: true,
      files: [fileId],
    };
    const asked = () =>
      model.requests.filter((body) => body.includes('confidential log')).length;
    const approve = async () => {
      await untilTask(mac, task.id, 'awaiting_approval');
      const heard = await listen(mac);
      const [first] = heard;
      heard.close();
      if (first?.type !== 'snapshot') throw new Error('No snapshot');
      const [request] = first.approvals;
      expect(request).toMatchObject({ taskId: task.id, tool: 'file.read' });
      await mac.send('POST', `${APPROVALS_PATH}/${request!.id}/decision`, {
        decision: 'approve',
        digest: request!.digest,
      });
    };
    await mac.send('POST', '/api/tasks', task);
    await untilTask(mac, task.id, 'awaiting_approval');
    expect(asked()).toBe(0);
    model.hold();
    await approve();
    await untilTask(mac, task.id, 'running');
    await vi.waitFor(() => {
      expect(asked()).toBe(1);
    }, 10_000);
    await mac.kill();
    await mac.start();
    await untilTask(mac, task.id, 'awaiting_approval');
    expect(asked()).toBe(1);
    model.release();
    await approve();
    await untilTask(mac, task.id, 'completed');
    expect(asked()).toBe(2);
    // Saved a moment after the result.
    await wait(200);
    await mac.stop();
    expect(
      auditOf(mac).filter((type) => /^(approval|file)/.test(type)),
    ).toEqual([
      'approval-requested',
      'approval-approved',
      'approval-consumed',
      'file-read',
      'approval-finished',
      'approval-requested',
      'approval-approved',
      'approval-consumed',
      'file-read',
      'approval-finished',
    ]);
    expectNothingReadable(mac);
  });
});

/** Connects like a page. Returns what it hears, with the snapshot first. */
async function listen(mac: Mac) {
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

describe.concurrent('a forced stop in the middle of the work', () => {
  it('loses nothing that was saved, and repeats only what is harmless', async () => {
    const { mac, model, things } = await createOffice();
    const before = await mac.look();
    model.hold();
    const { garden } = things;
    const seen = (await mac.turnOf(garden.id))!.id;
    await say(mac, garden.id, 'Count the trees');
    const waiting = { ...things.draft, id: randomUUID(), start: true };
    await mac.send('POST', '/api/tasks', waiting);
    await untilSaved(mac, garden.id);
    // Sent twice while it is answered.
    const repeat = () => say(mac, garden.id, 'Count the trees', seen);
    expect((await repeat()).status).toBe(202);
    expect((await say(mac, garden.id, 'Count the trees')).status).toBe(409);
    const page = await listen(mac);
    let asked = model.requests.length;
    await mac.kill();
    await page.closed;
    expectNothingReadable(mac);

    // The task was only waiting, and goes on. The answer is not repeated.
    await mac.start();
    const again = await listen(mac);
    expect(again[0]).toMatchObject({ type: 'snapshot' });
    expect(await mac.turnOf(garden.id)).toMatchObject({
      question: `${MARK} Count the trees`,
      answer: `${MARK} begin middle `,
      state: 'interrupted',
    });
    // The page never got its confirmation, and sends it once more.
    expect((await repeat()).status).toBe(202);
    await untilTask(mac, waiting.id, 'running');
    await vi.waitFor(() => {
      expect(model.requests).toHaveLength(asked + 1);
    });
    // Now a message waits behind the task.
    await say(mac, garden.id, 'Still there?');
    await untilAnswered(mac, garden.id, 'waiting');
    asked = model.requests.length;
    await mac.kill();

    model.release();
    await mac.start();
    // A text can be written again without harm, so this happens once.
    await untilTask(mac, waiting.id, 'completed');
    expect(
      (await mac.json<TaskDetails>(`/api/tasks/${waiting.id}`)).executions.map(
        ({ attempt, state }) => [attempt, state],
      ),
    ).toEqual([
      [2, 'completed'],
      [1, 'interrupted'],
    ]);
    expect(await mac.turnOf(garden.id)).toMatchObject({
      question: `${MARK} Still there?`,
      answer: '',
      state: 'interrupted',
    });
    expect(model.requests).toHaveLength(asked + 1);

    // Everything else is as it was.
    const after = await mac.look();
    const others = (seen: typeof after) => ({
      ...seen,
      tasks: seen.tasks.filter(({ task }) => task.id !== waiting.id),
      conversations: seen.conversations.filter(({ id }) => id !== garden.id),
    });
    expect(others(after)).toEqual(others(before));
    expect(
      after.conversations.find(({ id }) => id === garden.id)?.turns.slice(0, 2),
    ).toEqual(before.conversations.find(({ id }) => id === garden.id)?.turns);
    // And the conversation goes on where it was.
    await say(mac, garden.id, 'Go on');
    await untilAnswered(mac, garden.id);
    expect(model.requests.at(-1)).toMatch(/flowers.*Count the trees.*Go on/s);
    await mac.stop();
  });

  it('keeps the approval of a final report, and writes it once', async () => {
    const model = await createModel();
    const mac = await createMac(model);
    await mac.start();
    await mac.setUp();
    const { done } = createThings();
    const id = randomUUID();
    await mac.send('POST', '/api/tasks', { ...done, id, coordinate: true });
    const details = () => mac.json<TaskDetails>(`/api/tasks/${id}`);
    const until = (state: string) =>
      vi.waitFor(async () => {
        const found = await details();
        expect(found.task.state).toBe(state);
        return found;
      }, 10_000);
    const { plan } = await until('waiting_input');
    model.hold();
    await mac.send('POST', `/api/tasks/${id}/plan/accept`, {
      planId: plan!.id,
      parts: [0, 1],
    });
    const { parts = [] } = await until('waiting_dependency');
    // One part stays without a result.
    await mac.send('POST', `/api/tasks/${parts[1]!.id}/cancel`, {});
    model.release();
    const { task } = await until('waiting_input');
    model.hold();
    await mac.send('POST', `/api/tasks/${id}/report`, {
      version: task.version,
      partial: true,
      without: [],
      cancels: [],
    });
    await until('running');
    await mac.kill();
    model.release();
    await mac.start();
    const { task: whole, executions } = await until('completed');
    expect(whole.partial).toBe(true);
    expect(executions).toMatchObject([
      { kind: 'report', state: 'completed', report: { partial: true } },
      { kind: 'report', state: 'interrupted', report: { partial: true } },
      { kind: 'plan' },
    ]);
    expect(executions[0]?.report?.approvedAt).toBe(
      executions[1]?.report?.approvedAt,
    );
    await mac.stop();
  });

  it('keeps a plan, its acceptance and every part once', async () => {
    const model = await createModel();
    const mac = await createMac(model);
    await mac.start();
    await mac.setUp();
    const task = {
      ...createThings().done,
      id: randomUUID(),
      coordinate: true,
    };
    const { id } = task;
    await mac.send('POST', '/api/tasks', task);
    const details = () => mac.json<TaskDetails>(`/api/tasks/${id}`);
    const planned = await vi.waitFor(async () => {
      const found = await details();
      expect(found.task.plan).toBe('proposed');
      return found;
    }, 10_000);
    await mac.kill();
    model.hold();
    await mac.start();
    expect((await details()).plan).toEqual(planned.plan);
    const accept = () =>
      mac.send('POST', `/api/tasks/${id}/plan/accept`, {
        planId: planned.plan!.id,
        parts: [0, 1],
      });
    // Killed at once, while the first part is being written.
    await accept();
    await vi.waitFor(async () => {
      const { parts = [] } = await details();
      expect(parts.map(({ state }) => state)).toContain('running');
    }, 10_000);
    await mac.kill();
    model.release();
    await mac.start();
    await accept();
    await vi.waitFor(async () => {
      const { task: whole, parts = [] } = await details();
      expect(parts.map(({ state }) => state)).toEqual([
        'completed',
        'completed',
      ]);
      // With the final report of both.
      expect(whole.state).toBe('completed');
    }, 10_000);
    const { tasks } = await mac.json<{ tasks: Task[] }>('/api/tasks');
    expect(tasks).toHaveLength(3);
    // The second one had to wait, and was given the text of the first one.
    const { parts: [first, second] = [], executions } = await details();
    expect(executions.map(({ kind }) => kind)).toEqual(['report', 'plan']);
    const [one, other] = await Promise.all(
      [first!, second!].map((part) =>
        mac.json<TaskDetails>(`/api/tasks/${part.id}`),
      ),
    );
    expect(one!.executions.map(({ state }) => state)).toEqual([
      'completed',
      'interrupted',
    ]);
    expect(other!.executions).toHaveLength(1);
    expect(other!.messages).toMatchObject([{ fromTaskId: first!.id }]);
    await mac.stop();
    for (const file of readdirSync(join(mac.base, 'database'))) {
      const content = readFileSync(join(mac.base, 'database', file));
      expect(content.includes(MARK), file).toBe(false);
    }
    expect(mac.output()).not.toContain(MARK);
  });

  it('is not caused by a second office on the same data', async () => {
    const { mac, model, things } = await createOffice();
    model.hold();
    const task = { ...things.draft, id: randomUUID(), start: true };
    await mac.send('POST', '/api/tasks', task);
    await untilTask(mac, task.id, 'running');
    await say(mac, things.garden.id, 'Count the trees');
    const asked = model.requests.length;
    const second = mac.launch();
    const [code] = (await once(second, 'exit')) as [number];
    expect(code).toBe(1);
    expect(mac.output()).toContain('Backend could not start');
    // The first one doesn't notice, and nothing is done twice.
    expect((await mac.turnOf(things.garden.id))?.state).toBe('waiting');
    model.release();
    await untilTask(mac, task.id, 'completed');
    await untilAnswered(mac, things.garden.id);
    const { executions } = await mac.json<TaskDetails>(`/api/tasks/${task.id}`);
    expect(executions.map(({ state }) => state)).toEqual(['completed']);
    expect(model.requests).toHaveLength(asked + 1);
    await mac.stop();
  });
});

describe.concurrent('restoring a backup', () => {
  /** Changes, adds or deletes something of every kind. */
  async function changeEverything(mac: Mac, things: Things) {
    const { garden, house, draft, file, privateMemory } = things;
    const later = createThings();
    await mac.send('DELETE', `/api/conversations/${garden.id}`);
    const { version } = await mac.json<Conversation>(
      `/api/conversations/${house.id}`,
    );
    await mac.send('PATCH', `/api/conversations/${house.id}`, {
      version,
      title: 'Later',
    });
    await mac.send('DELETE', `/api/memories/${privateMemory.id}`);
    await mac.send('DELETE', `/api/files/${file.id}`);
    await mac.send('POST', `/api/tasks/${draft.id}/cancel`, {});
    await mac.send('PATCH', `/api/agents/${SOPHIE}`, {
      version: 2,
      personality: 'Later',
    });
    for (const { add } of additions(mac, {
      ...later,
      file: { ...later.file, path: 'later.txt' },
    })) {
      expect((await add()).status).toBeLessThan(300);
    }
    await untilTask(mac, later.done.id, 'completed');
  }
  const restore = (mac: Mac, id: string) =>
    mac.call('POST', `/api/backups/${id}/restore`, { password: PASSWORD });
  const restored = (mac: Mac) =>
    mac.output().match(/A backup was restored/g)?.length ?? 0;
  const untilRestored = (mac: Mac, times = 1) =>
    vi.waitFor(async () => {
      expect(restored(mac)).toBe(times);
      expect(await mac.isUp()).toBe(true);
    }, 20_000);

  it('brings back everything of that moment, and starts nothing', async () => {
    const { mac, model, things } = await createOffice();
    const { garden, draft } = things;
    model.hold();
    await say(mac, garden.id, 'Count the trees');
    const waiting = { ...draft, id: randomUUID(), start: true };
    await mac.send('POST', '/api/tasks', waiting);
    await untilSaved(mac, garden.id);
    const then = await mac.look();
    const { id } = await mac.backUp();
    model.release();
    await untilTask(mac, waiting.id, 'completed');
    await changeEverything(mac, things);
    const asked = model.requests.length;

    expect(
      (
        await mac.call('POST', `/api/backups/${id}/restore`, {
          password: 'synthetic wrong',
        })
      ).status,
    ).toBe(401);
    expect((await restore(mac, id)).status).toBe(202);
    await untilRestored(mac);
    // Whoever was signed in signs in again.
    expect((await mac.call('GET', '/api/tasks')).status).toBe(401);
    await mac.signIn();
    const now = await mac.look();
    expect(now.agents).toEqual(then.agents);
    expect(now.memories).toEqual(then.memories);
    expect(now.files).toEqual(then.files);
    expect(now.contents).toEqual(then.contents);
    expect(now.settings).toEqual({ ...then.settings, restored: true });
    // What was in the middle at that moment waits for the CEO.
    expect(now.tasks.map(({ task }) => [task.id, task.state])).toEqual(
      then.tasks.map(({ task }) => [
        task.id,
        task.id === waiting.id ? 'waiting_input' : task.state,
      ]),
    );
    expect(now.conversations).toEqual(
      then.conversations.map((one) =>
        one.id === garden.id
          ? {
              ...one,
              turns: one.turns.map((turn) =>
                turn.question.includes('Count')
                  ? { ...turn, state: 'interrupted' }
                  : turn,
              ),
            }
          : one,
      ),
    );
    await wait(300);
    expect(model.requests).toHaveLength(asked);
    // The IDs of that time are known again.
    for (const { add } of additions(mac, things)) {
      expect((await add()).status).toBeLessThan(300);
    }
    expect((await mac.look()).tasks).toHaveLength(then.tasks.length);
    expectNothingReadable(mac);
    await mac.stop();
    // What happened after the backup is still known.
    expect(auditOf(mac)).toEqual(
      expect.arrayContaining([
        'password-set',
        'profile-changed',
        'password-refused',
        'backup-restored',
        'signed-in',
      ]),
    );
  });

  it('happens completely or not at all, whenever the office is killed', async () => {
    const { mac, things } = await createOffice();
    const { id } = await mac.backUp();
    const old = await mac.look();
    await changeEverything(mac, things);
    const present = await mac.look();
    await mac.stop();
    const saved = `${mac.base}-saved`;
    cpSync(mac.base, saved, { recursive: true });

    const seen: string[] = [];
    for (const delay of [0, 220, 270, 320, 400, undefined]) {
      const times = restored(mac) + 1;
      rmSync(mac.base, { recursive: true });
      cpSync(saved, mac.base, { recursive: true });
      await mac.start();
      await mac.signIn();
      expect((await restore(mac, id)).status).toBe(202);
      if (delay === undefined) await untilRestored(mac, times);
      else await wait(delay);
      await mac.kill();
      await mac.start();
      await mac.signIn();
      const found = await mac.look();
      const isRestored =
        found.settings.values !== null &&
        found.conversations.some((one) => one.id === things.garden.id);
      seen.push(isRestored ? 'old' : 'present');
      expect({ ...found, settings: null }, `after ${String(delay)} ms`).toEqual(
        {
          ...(isRestored ? old : present),
          settings: null,
        },
      );
      await mac.stop();
      const log = auditOf(mac);
      // The profile was changed a second time after the backup.
      expect(log.filter((type) => type === 'profile-changed')).toHaveLength(2);
      expect(log.includes('backup-restored')).toBe(isRestored);
      expect(readdirSync(mac.base)).not.toContain('restore.json');
    }
    // The last one was finished before.
    expect(seen.at(-1)).toBe('old');
  });

  it('works on another Mac with only the backup and the recovery key', async () => {
    const { mac, model, things } = await createOffice();
    await mac.stop();
    const recoveryKey = createRecoveryKey();
    saveRecoveryKey(
      join(mac.base, 'database'),
      createKeyFile(mac.keys),
      recoveryKey,
    );
    await mac.start();
    const before = await mac.look();
    const { id } = await mac.backUp();
    await mac.stop();

    const other = await createMac(model);
    const store = createKeyFile(other.keys);
    const path = join(mac.base, 'backups', id);
    const options = { base: other.base, path, store };
    await expect(prepareRestore(options)).rejects.toThrow();
    replaceData(other.base, await prepareRestore({ ...options, recoveryKey }), {
      keepAside: false,
    });
    // The first Mac is gone, and with it everything but the backup.
    rmSync(mac.base, { recursive: true });
    rmSync(mac.keys);
    await other.start();
    await other.signIn();
    expect(await other.look()).toEqual({
      ...before,
      settings: { ...before.settings, restored: true },
    });
    await say(other, things.garden.id, 'Go on');
    await untilAnswered(other, things.garden.id);
    expect(model.requests.at(-1)).toMatch(/flowers.*trees.*Go on/s);
    expectNothingReadable(other);
    await other.stop();
  });
});
