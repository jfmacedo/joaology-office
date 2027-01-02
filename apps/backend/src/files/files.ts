import { createHash } from 'node:crypto';
import {
  FILE_AREAS,
  INITIAL_TEAM,
  isOfficeFile,
  readersOf,
  typeOfFile,
  type FileAccess,
  type FileArea,
  type FileChange,
  type FileDetails,
  type FileEvent,
  type FileList,
  type FileReader,
  type NewFile,
  type OfficeFile,
  type ResultFile,
} from '@office/shared';
import type { Roster } from '../agents/roster.ts';
import type { Live } from '../live/live.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { filePlace, resultPlace } from '../storage/migrations.ts';
import { isContentOf } from './content.ts';
import { DamagedFileError, type Vault } from './vault.ts';

const MOST_FILES = 1_000;
/** Bytes of all files together. */
const MOST_STORED = 2 * 1024 ** 3;

type Row = Record<string, unknown>;

export type FileRefusal =
  | 'file_damaged'
  | 'invalid_request'
  | 'name_taken'
  | 'no_access'
  | 'not_found'
  | 'outdated'
  | 'storage_full'
  | 'unsupported_file';

/** What the backend adds about a new file. */
interface Origin {
  origin: 'uploaded' | 'generated';
  executionId?: string;
}

interface FilesOptions {
  storage: Storage;
  vault: Vault;
  roster: Pick<Roster, 'team' | 'grantsOf'>;
  live: Pick<Live, 'publish' | 'add'>;
  now?: () => number;
  onProblem?: ((problem: string) => void) | undefined;
  /** Smaller only for tests. */
  mostStored?: number;
}

const checksumOf = (content: Buffer) =>
  createHash('sha256').update(content).digest('hex');

/**
 * The CEO's files: what is known about them in the database, and their
 * contents encrypted in the vault. Only the CEO can reach this. Who else may
 * read a file follows from the permissions of the employees. They get its words
 * only through `reading.ts`.
 */
export function createFiles({
  storage: { database, cipher },
  vault,
  roster,
  live,
  now = Date.now,
  onProblem = () => {},
  mostStored = MOST_STORED,
}: FilesOptions) {
  // What is said about a result stays when its task is deleted.
  const COLUMNS = `files.*, coalesce(task_executions.model, kept_model) AS model,
    coalesce(task_executions.simulated, kept_simulated) AS simulated,
    coalesce(task_executions.status = 'completed', kept_complete) AS complete,
    (SELECT json_group_array(task_id) FROM task_files
     WHERE file_id = files.id) AS task_ids`;
  const FROM = `FROM files
    LEFT JOIN task_executions ON task_executions.id = files.execution_id
    WHERE files.state = 'stored'`;
  const selectAll = database.prepare(
    `SELECT ${COLUMNS} ${FROM} ORDER BY files.created_at DESC, files.rowid DESC`,
  );
  const selectOne = database.prepare(
    `SELECT ${COLUMNS} ${FROM} AND files.id = ?`,
  );
  const selectAny = database.prepare('SELECT state FROM files WHERE id = ?');
  const selectUnfinished = database.prepare(
    `SELECT id FROM files WHERE state <> 'stored'`,
  );
  const selectIds = database.prepare('SELECT id FROM files');
  const selectUsed = database.prepare(
    'SELECT count(*) AS count, coalesce(sum(size), 0) AS size FROM files',
  );
  const selectAssignee = database.prepare(
    'SELECT assigned_agent_id FROM tasks WHERE id = ?',
  );
  const selectExecution = database.prepare(
    `SELECT id, agent_id, result FROM task_executions
     WHERE task_id = ? AND attempt = ? AND result IS NOT NULL`,
  );
  const selectSourceFiles = database.prepare(
    `SELECT execution_files.file_id FROM files JOIN execution_files
       ON execution_files.execution_id = files.execution_id
     WHERE files.id = :id
     UNION ALL
     -- Its task was deleted, so nobody can say what has gone into it.
     SELECT NULL FROM files WHERE id = :id AND kept_complete IS NOT NULL`,
  );
  const selectSourceMemories = database.prepare(
    `SELECT memory_id FROM files JOIN execution_memories
       ON execution_memories.execution_id = files.execution_id
     WHERE files.id = ?`,
  );
  const insert = database.prepare(
    `INSERT INTO files (id, created_by, agent_id, area, path, type, size,
       checksum, origin, execution_id, state, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'storing', 1, ?, ?)`,
  );
  const setState = database.prepare('UPDATE files SET state = ? WHERE id = ?');
  const updateDetails = database.prepare(
    `UPDATE files SET agent_id = ?, area = ?, path = ?, version = version + 1,
       updated_at = ?
     WHERE id = ?`,
  );
  const erase = database.prepare('DELETE FROM files WHERE id = ?');
  const link = database.prepare(
    'INSERT INTO task_files (task_id, file_id, relation) VALUES (?, ?, ?)',
  );
  const unlink = database.prepare(
    'DELETE FROM task_files WHERE task_id = ? AND file_id = ?',
  );

  function read(row: Row): OfficeFile {
    const id = String(row.id);
    const path = cipher.open(filePlace(id, 'path'), row.path);
    const file: unknown = {
      id,
      path,
      type: row.type,
      size: row.size,
      area: row.area,
      agentId: row.agent_id,
      taskIds: JSON.parse(String(row.task_ids)) as unknown,
      ...(row.origin === 'generated' && {
        generated: {
          ...(row.model !== null && { model: row.model }),
          simulated: row.simulated === 1,
          complete: row.complete === 1,
        },
      }),
      version: row.version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    if (!isOfficeFile(file)) throw new Error('Stored file data is invalid');
    return file;
  }

  let reported = false;
  /** One damaged entry must not hide all the others. */
  function readAll(): OfficeFile[] {
    const rows = selectAll.all();
    const files = rows.flatMap((row) => {
      try {
        return [read(row)];
      } catch {
        return [];
      }
    });
    if (files.length < rows.length && !reported) {
      reported = true;
      onProblem(
        `${String(rows.length - files.length)} stored files can't be read and are not shown`,
      );
    }
    return files;
  }

  const find = (id: string) => {
    const row = selectOne.get(id);
    return row && read(row);
  };

  /** From the permissions as they are now, so a change counts at once. */
  function access(): FileAccess {
    const readers = Object.fromEntries(
      FILE_AREAS.map((area): [FileArea, FileReader[]] => [area, []]),
    ) as Record<FileArea, FileReader[]>;
    for (const { id, active } of roster.team().employees) {
      if (!active) continue;
      const grants = roster.grantsOf(id)?.['file.read'] ?? {};
      for (const area of FILE_AREAS) {
        const permission = Object.hasOwn(grants, area)
          ? grants[area]
          : undefined;
        if (area !== 'ceo-private' && permission) {
          readers[area].push({
            agentId: id,
            needsApproval: permission !== 'allowed',
          });
        }
      }
    }
    return readers;
  }

  /** Why a file can't be kept like this, or undefined. */
  function refuse(
    id: string,
    details: FileDetails,
    linked: readonly string[],
  ): FileRefusal | undefined {
    const { area, agentId, path, taskIds } = details;
    if (area === 'own-workspace' && agentId === null) return 'invalid_request';
    const readers = readersOf(details, access());
    const mayRead = (one: unknown) =>
      readers.some((reader) => reader.agentId === one);
    if (agentId !== null && !mayRead(agentId)) return 'no_access';
    // A file can always be moved out of somebody's reach. Tasks that it has
    // belonged to before don't prevent that.
    for (const taskId of taskIds.filter((one) => !linked.includes(one))) {
      const task = selectAssignee.get(taskId);
      if (!task) return 'not_found';
      if (!mayRead(task.assigned_agent_id)) return 'no_access';
    }
    // Employees will ask for a file by its area and path.
    const taken = readAll().some(
      (one) =>
        one.id !== id &&
        one.area === area &&
        (area !== 'own-workspace' || one.agentId === agentId) &&
        one.path.toLowerCase() === path.toLowerCase(),
    );
    return taken ? 'name_taken' : undefined;
  }

  const report = (fileId: string, event: FileEvent) => {
    live.publish({ type: 'files' });
    live.add({ fileId, event });
  };

  /**
   * The entry comes first and counts only after the content is stored, so a
   * crash leaves nothing that looks like a complete file.
   */
  function store(
    { id, ...details }: NewFile,
    content: Buffer,
    { origin, executionId }: Origin,
  ): OfficeFile | FileRefusal {
    const { area, agentId, path, taskIds } = details;
    const type = typeOfFile(path);
    if (!type || !isContentOf(type, content)) return 'unsupported_file';
    const checksum = checksumOf(content);
    if (selectAny.get(id)) {
      // Sent twice. The first one counts.
      const row = selectOne.get(id);
      const known = row && read(row);
      const isSame =
        known?.path === path &&
        known.area === area &&
        known.agentId === agentId &&
        cipher.open(filePlace(id, 'checksum'), row?.checksum) === checksum;
      return isSame ? known : 'outdated';
    }
    const problem = refuse(id, details, []);
    if (problem) return problem;
    const used = selectUsed.get();
    if (
      Number(used?.count) >= MOST_FILES ||
      Number(used?.size) + content.length > mostStored
    ) {
      return 'storage_full';
    }
    inTransaction(database, () => {
      const at = now();
      insert.run(
        id,
        INITIAL_TEAM.ceo.id,
        agentId,
        area,
        cipher.seal(filePlace(id, 'path'), path),
        type,
        content.length,
        cipher.seal(filePlace(id, 'checksum'), checksum),
        origin,
        executionId ?? null,
        at,
        at,
      );
      for (const taskId of taskIds) {
        link.run(taskId, id, origin === 'generated' ? 'output' : 'input');
      }
    });
    try {
      vault.write(id, content);
      setState.run('stored', id);
    } catch (error) {
      finishRemoval(id);
      throw error;
    }
    const added = find(id);
    if (!added) throw new Error('The file was not saved');
    report(id, 'file-added');
    return added;
  }

  /** Tried again at the next start if it fails. */
  function finishRemoval(id: string): void {
    try {
      vault.remove(id);
      erase.run(id);
    } catch {
      onProblem('A file could not be removed completely. It is tried again');
    }
  }

  /** What a crash or a full disk has left. */
  function finishRemovals(): void {
    for (const { id } of selectUnfinished.all()) finishRemoval(String(id));
  }

  return {
    /** For files that were marked together with their task. */
    finishRemovals,

    list: (): FileList => ({ files: readAll(), access: access() }),
    find,

    /** Exactly which file it is now, for an approval. Without its content. */
    identityOf(id: string) {
      const row = selectOne.get(id);
      if (!row) return undefined;
      const { version, area, path, agentId } = read(row);
      const checksum = cipher.open(filePlace(id, 'checksum'), row.checksum);
      return { version, checksum, area, path, agentId };
    },

    /** What a kept result was made of. Nothing for other files. */
    sourcesOf: (id: string) => ({
      fileIds: selectSourceFiles
        .all({ id })
        .map(({ file_id }) => (file_id === null ? null : String(file_id))),
      memoryIds: selectSourceMemories
        .all(id)
        .map(({ memory_id }) => String(memory_id)),
    }),

    add: (file: NewFile, content: Buffer) =>
      store(file, content, { origin: 'uploaded' }),

    /**
     * Keeps the text of an attempt in the workspace of the employee who wrote
     * it. Only the CEO decides that: no model can create a file.
     */
    addResult({
      id,
      taskId,
      attempt,
      path,
    }: ResultFile): OfficeFile | FileRefusal {
      const type = typeOfFile(path);
      if (type !== 'markdown' && type !== 'text') return 'unsupported_file';
      const execution = selectExecution.get(taskId, attempt);
      if (!execution) return 'not_found';
      const executionId = String(execution.id);
      const text = cipher.open(resultPlace(executionId), execution.result);
      const agentId = String(execution.agent_id);
      return store(
        { id, path, area: 'own-workspace', agentId, taskIds: [taskId] },
        Buffer.from(text),
        { origin: 'generated', executionId },
      );
    },

    content(id: string): Buffer | FileRefusal {
      const row = selectOne.get(id);
      if (!row) return 'not_found';
      try {
        const content = vault.read(id, Number(row.size));
        const expected = cipher.open(filePlace(id, 'checksum'), row.checksum);
        if (checksumOf(content) === expected) return content;
      } catch (error) {
        if (!(error instanceof DamagedFileError)) throw error;
      }
      return 'file_damaged';
    },

    change(id: string, change: FileChange): OfficeFile | FileRefusal {
      const { version, ...details } = change;
      const changed = inTransaction(database, () => {
        const before = find(id);
        if (!before) return 'not_found';
        if (before.version !== version) return 'outdated';
        // Another ending would only pretend that it is something else.
        if (typeOfFile(details.path) !== before.type) {
          return 'unsupported_file';
        }
        const problem = refuse(id, details, before.taskIds);
        if (problem) return problem;
        updateDetails.run(
          details.agentId,
          details.area,
          cipher.seal(filePlace(id, 'path'), details.path),
          now(),
          id,
        );
        for (const taskId of before.taskIds) {
          if (!details.taskIds.includes(taskId)) unlink.run(taskId, id);
        }
        for (const taskId of details.taskIds) {
          if (!before.taskIds.includes(taskId)) link.run(taskId, id, 'input');
        }
        return find(id) ?? 'not_found';
      });
      if (typeof changed !== 'string') report(id, 'file-changed');
      return changed;
    },

    /** For good. There is no bin. */
    remove(id: string): boolean {
      if (!selectOne.get(id)) return false;
      setState.run('deleting', id);
      finishRemoval(id);
      report(id, 'file-deleted');
      return true;
    },

    /**
     * Finishes what a crash has left. Contents without an entry are only
     * reported: they can belong to a newer database, if an older copy of it
     * was put back.
     */
    start(): void {
      try {
        finishRemovals();
        const known = new Set(selectIds.all().map(({ id }) => String(id)));
        const stored = new Set(vault.ids());
        const missing = [...known].filter((id) => !stored.has(id)).length;
        const unknown = [...stored].filter((id) => !known.has(id)).length;
        if (missing > 0) onProblem(`${String(missing)} contents are missing`);
        if (unknown > 0) {
          onProblem(
            `${String(unknown)} contents are not in the database. They were left as they are`,
          );
        }
      } catch {
        onProblem('The stored files could not be checked');
      }
    },
  };
}

export type Files = ReturnType<typeof createFiles>;
