import {
  goesOn,
  type DeletionPreview,
  type DeletionRequest,
  type DeletionTarget,
  type TaskState,
} from '@office/shared';
import { createHash } from 'node:crypto';
import type { Recorder } from '../audit/recorder.ts';
import type { AuditEvent } from '../audit/events.ts';
import type { Files } from '../files/files.ts';
import type { Live } from '../live/live.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { filePlace, meetingPlace, taskPlace } from '../storage/migrations.ts';

interface DeletionOptions {
  storage: Storage;
  audit: Recorder;
  files: Pick<Files, 'finishRemovals'>;
  live: Pick<Live, 'publish'>;
  now?: () => number;
}

type Row = Readonly<Record<string, unknown>>;

/** Everything that belongs together, as it is stored now. */
export interface Found {
  tasks: readonly Row[];
  meetings: readonly Row[];
  files: readonly Row[];
  memories: readonly Row[];
  approvals: readonly Row[];
  versions: readonly number[];
}

export type DeletionRefusal =
  'not_found' | 'not_available' | 'outdated' | 'work_running';

const NOTHING: Found = {
  tasks: [],
  meetings: [],
  files: [],
  memories: [],
  approvals: [],
  versions: [],
};

const idsOf = (rows: readonly Row[]) => rows.map(({ id }) => String(id));

/**
 * Deletes for good what the CEO has seen in a preview. A group always goes as a
 * whole. Who may read a saved result follows from the attempt behind it, so a
 * result that stays becomes private to the CEO in the same transaction.
 */
export function createDeletion({
  storage: { database, cipher },
  audit,
  files,
  live,
  now = Date.now,
}: DeletionOptions) {
  const LISTED = '(SELECT value FROM json_each(?))';
  const select = {
    task: database.prepare('SELECT parent_id FROM tasks WHERE id = ?'),
    mission: database.prepare(
      `SELECT id, title, version, status, ended_at, updated_at FROM tasks
       WHERE id = :id OR mission_id = :id ORDER BY depth, rowid`,
    ),
    meeting: database.prepare(
      `SELECT id, title, version, status, ended_at, updated_at FROM meetings
       WHERE id = ?`,
    ),
    meetingsAbout: database.prepare(
      'SELECT id FROM meetings WHERE task_id = ? ORDER BY rowid',
    ),
    missionsFrom: database.prepare(
      `SELECT coalesce(mission_id, id) AS id FROM meeting_tasks
         JOIN tasks ON tasks.id = meeting_tasks.task_id
       WHERE meeting_id = ? ORDER BY position`,
    ),
    files: database.prepare(
      `SELECT id, path, version FROM files
       WHERE state = 'stored' AND execution_id IN
         (SELECT id FROM task_executions WHERE task_id IN ${LISTED})
       ORDER BY rowid`,
    ),
    memories: database.prepare(
      `SELECT id FROM memories WHERE task_id IN ${LISTED} ORDER BY rowid`,
    ),
    approvals: database.prepare(
      `SELECT id, state FROM approvals WHERE task_id IN ${LISTED}
       ORDER BY rowid`,
    ),
    /**
     * Where a group begins: nothing else has led to it. A meeting about a task
     * goes only with that task, and a task from a meeting only with that.
     */
    finished: database.prepare(
      `SELECT 'task' AS type, id FROM tasks
       WHERE parent_id IS NULL AND ended_at < :before AND updated_at < :before
         AND NOT EXISTS (SELECT 1 FROM meeting_tasks WHERE task_id = tasks.id)
       UNION ALL
       SELECT 'meeting', id FROM meetings
       WHERE task_id IS NULL AND ended_at < :before AND updated_at < :before`,
    ),
    versions: database.prepare(
      'SELECT version FROM agent_profiles WHERE agent_id = ? ORDER BY version',
    ),
  };
  /**
   * The labels of a result come from its attempt, so they are kept with it.
   * Without the attempt, nobody can say any more what has gone into it.
   */
  const releaseFiles = database.prepare(
    `UPDATE files SET area = 'ceo-private', agent_id = NULL,
       kept_model = (SELECT model FROM task_executions
         WHERE id = files.execution_id),
       kept_simulated = (SELECT simulated FROM task_executions
         WHERE id = files.execution_id),
       kept_complete = (SELECT status = 'completed' FROM task_executions
         WHERE id = files.execution_id),
       execution_id = NULL,
       state = iif(state = 'stored' AND ?, 'deleting', state),
       version = version + 1, updated_at = ?
     WHERE execution_id IN
       (SELECT id FROM task_executions WHERE task_id IN ${LISTED})`,
  );
  const ATTEMPTS = `(SELECT id FROM task_executions WHERE task_id IN ${LISTED})`;
  /** Each with the IDs of the tasks for every question mark. */
  const eraseTasks = [
    `DELETE FROM agent_messages
     WHERE from_execution_id IN ${ATTEMPTS} OR to_execution_id IN ${ATTEMPTS}`,
    `DELETE FROM execution_files WHERE execution_id IN ${ATTEMPTS}`,
    `DELETE FROM execution_memories WHERE execution_id IN ${ATTEMPTS}`,
    `DELETE FROM task_report_parts WHERE execution_id IN ${ATTEMPTS}`,
    `DELETE FROM task_reports WHERE execution_id IN ${ATTEMPTS}`,
    `DELETE FROM task_dependencies WHERE task_id IN ${LISTED}`,
    `DELETE FROM task_attachments WHERE task_id IN ${LISTED}`,
    `DELETE FROM task_files WHERE task_id IN ${LISTED}`,
    `DELETE FROM meeting_tasks WHERE task_id IN ${LISTED}`,
    `DELETE FROM approvals WHERE task_id IN ${LISTED}`,
    `DELETE FROM task_plans WHERE task_id IN ${LISTED}`,
    `DELETE FROM task_executions WHERE task_id IN ${LISTED}`,
  ].map((sql) => ({
    statement: database.prepare(sql),
    lists: sql.split('?').length - 1,
  }));
  const eraseMeetings = database.prepare(
    `DELETE FROM meetings WHERE id IN ${LISTED}`,
  );
  // The memories from them stay, and the database empties their reference.
  const eraseTaskRows = database.prepare(
    `DELETE FROM tasks WHERE id IN ${LISTED}`,
  );
  const eraseVersion = database.prepare(
    'DELETE FROM agent_profiles WHERE agent_id = ? AND version = ?',
  );

  /** A mission, the meetings about it, the tasks from these, and so on. */
  function groupOf({ type, id }: { type: 'task' | 'meeting'; id: string }) {
    const tasks = new Map<string, Row>();
    const meetings = new Map<string, Row>();
    const addMission = (mission: string) => {
      for (const row of select.mission.all({ id: mission })) {
        const one = String(row.id);
        if (tasks.has(one)) continue;
        tasks.set(one, row);
        for (const about of idsOf(select.meetingsAbout.all(one))) {
          addMeeting(about);
        }
      }
    };
    const addMeeting = (meeting: string) => {
      const row = select.meeting.get(meeting);
      if (!row || meetings.has(meeting)) return;
      meetings.set(meeting, row);
      for (const made of idsOf(select.missionsFrom.all(meeting))) {
        addMission(made);
      }
    };
    if (type === 'task') addMission(id);
    else addMeeting(id);
    return { tasks: [...tasks.values()], meetings: [...meetings.values()] };
  }

  function find(target: DeletionTarget): Found | DeletionRefusal {
    if (target.type === 'profile') {
      const all = select.versions
        .all(target.agentId)
        .map(({ version }) => Number(version));
      const earlier = all.slice(0, -1);
      const versions =
        target.version === null
          ? earlier
          : earlier.filter((one) => one === target.version);
      if (versions.length > 0) return { ...NOTHING, versions };
      // The present one always stays.
      return all.at(-1) === target.version && target.version !== null
        ? 'not_available'
        : 'not_found';
    }
    // A part belongs to what others have made of it.
    if (target.type === 'task') {
      const row = select.task.get(target.id);
      if (row && row.parent_id !== null) return 'not_available';
    }
    const group = groupOf(target);
    if (group.tasks.length + group.meetings.length === 0) return 'not_found';
    return withRest(group);
  }

  /** With what belongs to these tasks. */
  function withRest(group: Pick<Found, 'tasks' | 'meetings'>): Found {
    const list = JSON.stringify(idsOf(group.tasks));
    return {
      ...NOTHING,
      ...group,
      files: select.files.all(list),
      memories: select.memories.all(list),
      approvals: select.approvals.all(list),
    };
  }

  /** Nothing has ended later, and nothing is open, a draft or going on. */
  const isOver = (found: Found, before: number) =>
    !isRunning(found) &&
    [...found.tasks, ...found.meetings].every(
      ({ status, ended_at, updated_at }) =>
        (status === 'completed' ||
          status === 'failed' ||
          status === 'cancelled') &&
        ended_at !== null &&
        Number(ended_at) < before &&
        Number(updated_at) < before,
    );

  const isRunning = ({ tasks, meetings, approvals }: Found) =>
    tasks.some(({ status }) => goesOn(status as TaskState)) ||
    meetings.some(({ status }) => status === 'running') ||
    // It ends with its task, and only then is it over.
    approvals.some(({ state }) => state === 'pending' || state === 'approved');

  /** Of exactly this, in exactly this state. */
  const digestOf = (target: DeletionTarget, found: Found) =>
    createHash('sha256')
      .update(
        JSON.stringify([
          target,
          ...[
            found.tasks,
            found.meetings,
            found.files,
            found.memories,
            found.approvals,
          ].map((rows) =>
            rows.map(({ id, version, state }) => [id, version, state]),
          ),
          found.versions,
        ]),
      )
      .digest('hex');

  function named(
    rows: readonly Row[],
    column: 'title' | 'path',
    placeOf: (id: string) => string[],
  ) {
    return rows.map((row) => {
      const id = String(row.id);
      try {
        return { id, name: cipher.open(placeOf(id), row[column]) };
      } catch {
        return { id, name: null };
      }
    });
  }

  /** Who and how many, and never a word of it. */
  function entriesFor(
    target: DeletionTarget,
    found: Found,
    filesToo: boolean,
  ): AuditEvent[] {
    const about =
      target.type === 'task'
        ? { taskId: target.id }
        : target.type === 'meeting'
          ? { meetingId: target.id }
          : {
              agentId: target.agentId,
              ...(target.version !== null && { version: target.version }),
            };
    return (
      [
        ['tasks', found.tasks.length],
        ['meetings', found.meetings.length],
        ['files', filesToo ? found.files.length : 0],
        ['approvals', found.approvals.length],
        ['employees', found.versions.length],
      ] as const
    ).flatMap(([data, count]) =>
      count > 0
        ? [{ type: 'data-deleted' as const, data, count, ...about }]
        : [],
    );
  }

  /** Only in a transaction. */
  function erase(found: Found, deleteFiles = false): void {
    // Tasks, plans and attempts refer to each other, so the database checks
    // all of it at the end. It ends with this transaction.
    database.exec('PRAGMA defer_foreign_keys = ON');
    const list = JSON.stringify(idsOf(found.tasks));
    releaseFiles.run(Number(deleteFiles), now(), list);
    for (const { statement, lists } of eraseTasks) {
      statement.run(...Array<string>(lists).fill(list));
    }
    eraseMeetings.run(JSON.stringify(idsOf(found.meetings)));
    eraseTaskRows.run(list);
  }

  /** Otherwise the log of the database still holds the encrypted texts. */
  function emptyLog(): void {
    try {
      database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch {
      // It happens by itself later.
    }
  }

  /** After the transaction, for everybody who shows it. */
  function told(found: Found): void {
    live.publish({
      type: 'deleted',
      taskIds: idsOf(found.tasks),
      meetingIds: idsOf(found.meetings),
    });
    if (found.files.length > 0) live.publish({ type: 'files' });
    if (found.memories.length > 0) live.publish({ type: 'memories' });
    live.publish({ type: 'figures' });
  }

  /** The titles of these, or null for one that can't be read. */
  const namesOf = ({ tasks, meetings }: Found) => ({
    tasks: named(tasks, 'title', (id) => taskPlace(id, 'title')),
    meetings: named(meetings, 'title', (id) => meetingPlace(id, 'title')),
  });

  return {
    preview(target: DeletionTarget): DeletionPreview | DeletionRefusal {
      const found = find(target);
      if (typeof found === 'string') return found;
      return {
        digest: digestOf(target, found),
        running: isRunning(found),
        ...namesOf(found),
        files: named(found.files, 'path', (id) => filePlace(id, 'path')),
        memories: found.memories.length,
        approvals: found.approvals.length,
        versions: found.versions,
      };
    },

    /**
     * All of it or nothing, and only what the preview has shown. Throws if the
     * audit log can't record it, and then nothing is deleted.
     */
    delete({
      target,
      digest,
      deleteFiles,
    }: Omit<DeletionRequest, 'password'>): DeletionRefusal | undefined {
      const result = inTransaction(database, () => {
        const found = find(target);
        if (typeof found === 'string') return found;
        if (digestOf(target, found) !== digest) return 'outdated';
        if (isRunning(found)) return 'work_running';
        erase(found, deleteFiles);
        if (target.type === 'profile') {
          for (const version of found.versions) {
            eraseVersion.run(target.agentId, version);
          }
        }
        for (const entry of entriesFor(target, found, deleteFiles)) {
          audit.demand(entry);
        }
        return found;
      });
      if (typeof result === 'string') return result;
      // From here on it is deleted. A content that can't be removed now is
      // removed at the next start, and nobody sees it until then.
      if (deleteFiles) files.finishRemovals();
      emptyLog();
      if (target.type === 'profile') {
        live.publish({ type: 'agents' });
        return undefined;
      }
      told(result);
      return undefined;
    },

    /**
     * Groups that ended before this time. One with a saved result is left
     * out and counted, so that nobody loses a file by it.
     */
    finishedBefore(before: number): { found: Found; kept: number } {
      const groups = select.finished
        .all({ before })
        .map(({ type, id }) =>
          withRest(groupOf({ type, id } as Parameters<typeof groupOf>[0])),
        )
        .filter((one) => isOver(one, before));
      const free = groups.filter(({ files: saved }) => saved.length === 0);
      const all = <Key extends Exclude<keyof Found, 'versions'>>(key: Key) =>
        free.flatMap((one) => one[key]);
      return {
        found: {
          ...NOTHING,
          tasks: all('tasks'),
          meetings: all('meetings'),
          memories: all('memories'),
          approvals: all('approvals'),
        },
        kept: groups.length - free.length,
      };
    },
    erase,
    emptyLog,
    told,
    named,
    namesOf,
  };
}

export type Deletion = ReturnType<typeof createDeletion>;
