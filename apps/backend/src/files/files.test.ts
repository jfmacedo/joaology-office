import { randomUUID } from 'node:crypto';
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FileDetails, OfficeFile } from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoster } from '../agents/roster.ts';
import type { Storage } from '../storage/database.ts';
import { createTaskStore } from '../tasks/taskStore.ts';
import { openTestStorage } from '../testing.ts';
import { createFiles, type FileRefusal } from './files.ts';
import { createVault } from './vault.ts';
import { forbid } from '../testPermissions.ts';

const SOPHIE = 'agent-01';
const WILL = 'agent-02';
const SECRET = 'synthetic private content';
const NAME = 'Synthetic-private-name.txt';

let parent: string;
let folder: string;
beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), 'office-test-'));
  folder = join(parent, 'files');
  mkdirSync(folder, { mode: 0o700 });
});
afterEach(() => {
  rmSync(parent, { recursive: true });
});

function openFiles(storage: Storage = openTestStorage(), mostStored?: number) {
  const problems: string[] = [];
  const events: string[] = [];
  const roster = createRoster(storage);
  const vault = createVault(folder, storage.cipher);
  const files = createFiles({
    storage,
    vault,
    roster,
    live: {
      publish: () => {},
      add: ({ event }) => events.push(event),
    },
    onProblem: (problem) => problems.push(problem),
    ...(mostStored !== undefined && { mostStored }),
  });
  const tasks = createTaskStore(storage, {
    now: () => 1,
    onProblem: () => {},
  });
  const add = (
    details: Partial<FileDetails> = {},
    content: string | Buffer = SECRET,
    id = randomUUID() as string,
  ) =>
    files.add(
      {
        id,
        path: NAME,
        area: 'ceo-private',
        agentId: null,
        taskIds: [],
        ...details,
      },
      Buffer.from(content),
    );
  const addTask = (assigneeId: string) => {
    const id = randomUUID();
    tasks.add({
      id,
      title: 'Synthetic',
      description: '',
      assigneeId,
      priority: 'medium',
      dueAt: null,
      language: 'en-GB',
      start: true,
    });
    return id;
  };
  return { files, add, addTask, tasks, storage, vault, problems, events };
}

function ok(result: OfficeFile | FileRefusal): OfficeFile {
  if (typeof result === 'string') throw new Error(result);
  return result;
}
const only = () => join(folder, readdirSync(folder)[0] ?? '');

describe('stored files', () => {
  it('come back as they were, also after a restart', () => {
    const { add, storage } = openFiles();
    const added = ok(add({ path: 'Ano 2026/Orçamento.csv' }, 'a;b\n1;2'));
    const { files } = openFiles(storage);
    expect(files.list().files).toEqual([added]);
    expect(files.content(added.id)).toEqual(Buffer.from('a;b\n1;2'));
  });

  it('never show their name or content on the disk or in the database', () => {
    const { add, storage } = openFiles();
    const { id } = ok(add());
    expect(readdirSync(folder)).toEqual([`${id}.encrypted`]);
    expect(readFileSync(only()).includes(SECRET)).toBe(false);
    expect(statSync(only()).mode & 0o777).toBe(0o600);
    const row = storage.database.prepare('SELECT * FROM files').get() ?? {};
    for (const value of Object.values(row)) {
      const bytes = Buffer.from(
        value instanceof Uint8Array ? value : String(value),
      );
      expect(bytes.includes('private-name')).toBe(false);
    }
  });

  it('are added once, however often they are sent', () => {
    const { files, add } = openFiles();
    const id = randomUUID();
    const first = add({}, SECRET, id);
    expect(add({}, SECRET, id)).toEqual(first);
    expect(add({}, 'something else', id)).toBe('outdated');
    expect(add({ path: 'other.txt' }, SECRET, id)).toBe('outdated');
    expect(files.list().files).toHaveLength(1);
  });

  it('need different names in the same area only', () => {
    const { add } = openFiles();
    ok(add());
    expect(add({ path: NAME.toUpperCase() })).toBe('name_taken');
    ok(add({ path: `Folder/${NAME}` }));
    ok(add({ area: 'own-workspace', agentId: WILL }));
    ok(add({ area: 'own-workspace', agentId: SOPHIE }));
    expect(add({ area: 'own-workspace', agentId: SOPHIE })).toBe('name_taken');
  });

  it('stop when there is no room', () => {
    const { files, add } = openFiles(openTestStorage(), 30);
    ok(add());
    expect(add({ path: 'b.txt' })).toBe('storage_full');
    expect(files.list().files).toHaveLength(1);
    expect(readdirSync(folder)).toHaveLength(1);
  });

  it('are deleted for good', () => {
    const { files, add, events } = openFiles();
    const { id } = ok(add());
    expect(files.remove(id)).toBe(true);
    expect(files.remove(id)).toBe(false);
    expect(files.content(id)).toBe('not_found');
    expect(readdirSync(folder)).toEqual([]);
    expect(events).toEqual(['file-added', 'file-deleted']);
  });
});

describe('the kind of a file', () => {
  const zip = (...names: string[]) =>
    Buffer.from(`PK\x03\x04[Content_Types].xml ${names.join(' ')}`);
  it.each([
    ['a.txt', Buffer.from('Olá\n\ttudo bem')],
    ['a.csv', Buffer.from('Ol\xe1;1', 'latin1')],
    ['a.pdf', Buffer.from('%PDF-1.7 ')],
    ['a.docx', zip('word/document.xml')],
    ['a.xlsx', zip('xl/workbook.xml')],
    ['a.PNG', Buffer.from('\x89PNG\r\n\x1a\n..', 'latin1')],
    ['a.jpg', Buffer.from('\xff\xd8\xff..', 'latin1')],
    ['a.webp', Buffer.from('RIFF1234WEBP')],
    ['a.gif', Buffer.from('GIF89a..')],
  ])('accepts %s', (path, content) => {
    ok(openFiles().add({ path }, content));
  });

  it.each([
    ['page.html', Buffer.from('<p>')],
    ['picture.svg', Buffer.from('<svg>')],
    ['run.sh', Buffer.from('echo')],
    ['run.command', Buffer.from('echo')],
    ['none', Buffer.from('text')],
    ['program.txt', Buffer.from('\xcf\xfa\xed\xfe\x07\x00\x00\x01', 'latin1')],
    ['page.pdf', Buffer.from('<script>')],
    ['page.png', Buffer.from('<script>')],
    ['macro.docx', zip('word/document.xml', 'word/vbaProject.bin')],
    ['table.docx', zip('xl/workbook.xml')],
    ['empty.txt', Buffer.alloc(0)],
  ])('refuses %s', (path, content) => {
    const { add } = openFiles();
    expect(add({ path }, content)).toBe('unsupported_file');
    expect(readdirSync(folder)).toEqual([]);
  });

  it('stays the same when a file is renamed', () => {
    const { files, add } = openFiles();
    const { id, version, area, agentId, taskIds } = ok(add());
    const change = { version, area, agentId, taskIds };
    expect(files.change(id, { ...change, path: 'a.pdf' })).toBe(
      'unsupported_file',
    );
    expect(ok(files.change(id, { ...change, path: 'b.txt' })).path).toBe(
      'b.txt',
    );
    expect(files.change(id, { ...change, path: 'c.txt' })).toBe('outdated');
  });
});

describe('who may read a file', () => {
  it('is nobody but the CEO for a private one', () => {
    const { files, add } = openFiles();
    expect(files.list().access['ceo-private']).toEqual([]);
    expect(add({ agentId: WILL })).toBe('no_access');
  });

  it('follows the permissions of the employees', () => {
    const { access } = openFiles().files.list();
    expect(access['finance-documents']).toEqual([
      { agentId: WILL, needsApproval: false },
    ]);
    expect(access['security-logs']).toEqual([
      { agentId: SOPHIE, needsApproval: true },
      { agentId: 'agent-04', needsApproval: false },
    ]);
  });

  it('decides to whom and to which tasks a file can belong', () => {
    const { add, addTask } = openFiles();
    const finance = { area: 'finance-documents' } as const;
    expect(add({ ...finance, agentId: SOPHIE })).toBe('no_access');
    expect(add({ ...finance, taskIds: [addTask(SOPHIE)] })).toBe('no_access');
    expect(add({ taskIds: [addTask(WILL)] })).toBe('no_access');
    expect(
      add({
        area: 'own-workspace',
        agentId: SOPHIE,
        taskIds: [addTask(WILL)],
      }),
    ).toBe('no_access');
    expect(add({ area: 'own-workspace' })).toBe('invalid_request');
    expect(add({ ...finance, taskIds: [randomUUID()] })).toBe('not_found');
    ok(add({ ...finance, agentId: WILL, taskIds: [addTask(WILL)] }));
  });

  it('changes at once when a permission is taken away', () => {
    const { files, add, storage } = openFiles();
    const finance = { area: 'finance-documents', agentId: WILL } as const;
    ok(add(finance));
    forbid(storage, WILL, 'file.read', 'finance-documents');
    expect(files.list().access['finance-documents']).toEqual([]);
    expect(add({ ...finance, path: 'b.txt' })).toBe('no_access');
  });

  it('can always be limited again', () => {
    const { files, add, addTask } = openFiles();
    const taskIds = [addTask(WILL)];
    const { id, version, path } = ok(
      add({ area: 'finance-documents', taskIds }),
    );
    const moved = files.change(id, {
      version,
      path,
      area: 'ceo-private',
      agentId: null,
      taskIds,
    });
    expect(ok(moved)).toMatchObject({ area: 'ceo-private', taskIds });
  });
});

describe('the result of a task', () => {
  it('becomes a file of the employee who wrote it', () => {
    const { files, tasks, addTask } = openFiles();
    const taskId = addTask(WILL);
    const attempt = tasks.begin(taskId, true);
    if (!attempt) throw new Error('Not started');
    const request = { taskId, attempt: 1, path: 'Result.md' };
    expect(files.addResult({ ...request, id: randomUUID() })).toBe('not_found');
    tasks.finish(attempt, 'failed', {
      problem: 'cut_off',
      result: '# Olá',
      model: 'mock:1',
      simulated: true,
    });
    const file = ok(files.addResult({ ...request, id: randomUUID() }));
    expect(file).toMatchObject({
      area: 'own-workspace',
      agentId: WILL,
      taskIds: [taskId],
      generated: { model: 'mock:1', simulated: true, complete: false },
    });
    expect(files.content(file.id)).toEqual(Buffer.from('# Olá'));
    expect(
      files.addResult({ ...request, id: randomUUID(), path: 'a.pdf' }),
    ).toBe('unsupported_file');
  });
});

describe('the folder of the files', () => {
  it.each(['../office', '/etc/passwd', '', 'a/b', '..'])(
    'takes no path: %j',
    (path) => {
      const { vault } = openFiles();
      expect(() => vault.read(path, 1)).toThrow('Not the ID');
      expect(() => {
        vault.remove(path);
      }).toThrow('Not the ID');
      expect(() => {
        vault.write(path, Buffer.from('x'));
      }).toThrow('Not the ID');
    },
  );

  it.each<[string, (path: string, outside: string) => void]>([
    [
      'a link',
      (path, outside) => {
        renameSync(path, outside);
        symlinkSync(outside, path);
      },
    ],
    [
      'a second name of a file elsewhere',
      (path, outside) => {
        linkSync(path, outside);
      },
    ],
    [
      'a folder',
      (path) => {
        rmSync(path);
        mkdirSync(path);
      },
    ],
    [
      'other bytes',
      (path) => {
        const bytes = readFileSync(path);
        bytes[bytes.length - 1] = (bytes.at(-1) ?? 0) ^ 1;
        writeFileSync(path, bytes);
      },
    ],
    [
      'a longer file',
      (path) => {
        writeFileSync(path, 'x', { flag: 'a' });
      },
    ],
    [
      'nothing',
      (path) => {
        rmSync(path);
      },
    ],
  ])('opens no file that was replaced by %s', (_what, replace) => {
    const { files, add } = openFiles();
    const { id } = ok(add());
    replace(only(), join(parent, 'outside'));
    expect(files.content(id)).toBe('file_damaged');
  });

  it('notices two files that were swapped', () => {
    const { files, add } = openFiles();
    const one = join(folder, `${ok(add()).id}.encrypted`);
    const { id } = ok(add({ path: 'b.txt' }, SECRET.toUpperCase()));
    writeFileSync(join(folder, `${id}.encrypted`), readFileSync(one));
    expect(files.content(id)).toBe('file_damaged');
  });

  it('must not be replaced while the office is open', () => {
    const { add } = openFiles();
    const elsewhere = join(parent, 'elsewhere');
    renameSync(folder, elsewhere);
    symlinkSync(elsewhere, folder);
    expect(() => add()).toThrow('replaced');
    expect(readdirSync(elsewhere)).toEqual([]);
    rmSync(folder);
    mkdirSync(folder);
    expect(() => add()).toThrow('replaced');
  });

  it('removes a link itself and not what it leads to', () => {
    const { files, add } = openFiles();
    const { id } = ok(add());
    const outside = join(parent, 'outside');
    renameSync(only(), outside);
    symlinkSync(outside, join(folder, `${id}.encrypted`));
    files.remove(id);
    expect(readdirSync(folder)).toEqual([]);
    expect(statSync(outside).isFile()).toBe(true);
  });
});

describe('after a crash', () => {
  it('removes what was not stored or not deleted completely', () => {
    const { add, storage } = openFiles();
    const kept = ok(add());
    const half = ok(add({ path: 'b.txt' }));
    const gone = ok(add({ path: 'c.txt' }));
    const set = storage.database.prepare(
      'UPDATE files SET state = ? WHERE id = ?',
    );
    set.run('storing', half.id);
    set.run('deleting', gone.id);
    writeFileSync(join(folder, `${half.id}.encrypted.1.tmp`), 'part');

    const { files, problems } = openFiles(storage);
    expect(files.list().files).toEqual([kept]);
    files.start();
    expect(readdirSync(folder)).toEqual([`${kept.id}.encrypted`]);
    expect(problems).toEqual([]);
  });

  it('keeps contents that only a newer database knows', () => {
    const { add } = openFiles();
    ok(add());
    const { files, problems } = openFiles();
    files.start();
    expect(readdirSync(folder)).toHaveLength(1);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('left as they are');
  });

  it('leaves nothing if the content can not be written', () => {
    const { files, add, storage } = openFiles();
    const elsewhere = join(parent, 'elsewhere');
    renameSync(folder, elsewhere);
    expect(() => add()).toThrow();
    renameSync(elsewhere, folder);
    files.start();
    expect(files.list().files).toEqual([]);
    expect(storage.database.prepare('SELECT id FROM files').all()).toEqual([]);
  });

  it('shows the others if one entry is damaged', () => {
    const { files, add, storage, problems } = openFiles();
    const kept = ok(add());
    const { id } = ok(add({ path: 'b.txt' }));
    storage.database
      .prepare('UPDATE files SET path = ? WHERE id = ?')
      .run(Buffer.alloc(40), id);
    expect(files.list().files).toEqual([kept]);
    expect(problems).toHaveLength(1);
  });
});
