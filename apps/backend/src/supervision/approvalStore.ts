import type { Storage } from '../storage/database.ts';
import {
  APPROVAL_LIFETIME,
  approvalPlace,
  approvalStatePlace,
  EMPTY_APPROVALS,
  type ApprovalMarker,
  type ApprovalRow,
} from '../storage/migrations.ts';

/** Why an open request no longer counts. Codes only, for the audit log too. */
export type WithdrawalReason =
  | 'paused'
  | 'signed_out'
  | 'restarted'
  | 'restored'
  | 'not_allowed'
  | 'changed'
  | 'clock_changed';

export type ApprovalOutcome = 'succeeded' | 'failed' | 'unknown';

/** Exactly what the CEO decides about. Erased as soon as it is over. */
export interface ApprovalDetails {
  parameters: Readonly<Record<string, string>>;
  /** Of the operation with its task, and the exact version of its file. */
  digest: string;
  /** In which the CEO has approved it. */
  sessionId?: string;
}

export interface Approval extends ApprovalRow {
  /** Undefined once it is over. */
  details?: ApprovalDetails;
}

const isOpen = ({ state }: ApprovalRow) =>
  state === 'pending' || state === 'approved';

const isNumber = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;

function readMarker(text: string): ApprovalMarker | undefined {
  const value = JSON.parse(text) as Partial<ApprovalMarker>;
  return isNumber(value.seen) &&
    Array.isArray(value.open) &&
    value.open.every(
      (one) =>
        Array.isArray(one) && typeof one[0] === 'string' && isNumber(one[1]),
    )
    ? { seen: value.seen, open: value.open }
    : undefined;
}

const text = (value: unknown) => (typeof value === 'string' ? value : null);
const number = (value: unknown) => (value === null ? null : Number(value));

/**
 * The requests in the database. Each one is sealed together with its state and
 * its times, so none of them can be changed from outside. A marker, sealed too,
 * knows which ones are open and how often each has changed. So an earlier state
 * that is put back, such as one that was not used yet, doesn't count. Use it
 * only inside a transaction, except for reading.
 */
export function createApprovalStore({ database, cipher }: Storage) {
  const COLUMNS = `id, agent_id, task_id, tool, scope, file_id, test, state,
    reason, outcome, requested_at, expires_at, decided_at, ended_at, revision,
    content`;
  const selectOpen = database.prepare(
    `SELECT ${COLUMNS} FROM approvals WHERE state IN ('pending', 'approved')
     ORDER BY requested_at, rowid`,
  );
  const selectOver = database.prepare(
    `SELECT ${COLUMNS} FROM approvals
     WHERE state NOT IN ('pending', 'approved')
     ORDER BY ended_at DESC, rowid DESC`,
  );
  const selectForTask = database.prepare(
    `SELECT 1 FROM approvals
     WHERE task_id = ? AND state IN ('pending', 'approved') LIMIT 1`,
  );
  const insert = database.prepare(
    `INSERT INTO approvals (${COLUMNS})
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const update = database.prepare(
    `UPDATE approvals SET state = ?, reason = ?, outcome = ?, decided_at = ?,
       ended_at = ?, revision = ?, content = ?
     WHERE id = ? AND revision = ?`,
  );
  const erase = database.prepare('DELETE FROM approvals WHERE id = ?');
  const eraseOld = database.prepare(
    `DELETE FROM approvals
     WHERE state NOT IN ('pending', 'approved') AND ended_at <= ?`,
  );
  const selectMarker = database.prepare('SELECT content FROM approval_state');
  const saveMarker = database.prepare(
    `INSERT INTO approval_state (id, content) VALUES (1, ?)
     ON CONFLICT (id) DO UPDATE SET content = excluded.content`,
  );

  const seal = ({ details, ...row }: Approval) =>
    cipher.seal(approvalPlace(row), JSON.stringify(details ?? {}));

  /** Undefined if it was not written like this by the office. */
  function read(row: Record<string, unknown>): Approval | undefined {
    const known: ApprovalRow = {
      id: String(row.id),
      agentId: String(row.agent_id),
      taskId: text(row.task_id),
      tool: String(row.tool),
      scope: String(row.scope),
      fileId: text(row.file_id),
      test: row.test === 1,
      state: row.state as ApprovalRow['state'],
      reason: text(row.reason),
      outcome: text(row.outcome),
      requestedAt: Number(row.requested_at),
      expiresAt: Number(row.expires_at),
      decidedAt: number(row.decided_at),
      endedAt: number(row.ended_at),
      revision: Number(row.revision),
    };
    try {
      const details = JSON.parse(
        cipher.open(approvalPlace(known), row.content),
      ) as ApprovalDetails;
      // Also if a mistake in the office has saved it.
      if (known.expiresAt !== known.requestedAt + APPROVAL_LIFETIME) {
        return undefined;
      }
      return isOpen(known) ? { ...known, details } : known;
    } catch {
      return undefined;
    }
  }

  function marker(): ApprovalMarker | undefined {
    try {
      return readMarker(
        cipher.open(approvalStatePlace, selectMarker.get()?.content),
      );
    } catch {
      return undefined;
    }
  }

  const keepMarker = (value: ApprovalMarker) =>
    saveMarker.run(cipher.seal(approvalStatePlace, JSON.stringify(value)));

  /** Open ones that can be trusted, and the IDs of all others. */
  function inspect(isOver: (id: string) => boolean = () => false) {
    const known = marker();
    const expected = new Map(known?.open);
    const open: Approval[] = [];
    const damaged = new Set<string>();
    for (const row of selectOpen.all()) {
      const id = String(row.id);
      const approval = read(row);
      if (approval && expected.get(id) === approval.revision && !isOver(id)) {
        open.push(approval);
      } else damaged.add(id);
      expected.delete(id);
    }
    // Deleted, or changed into one that is over.
    for (const id of expected.keys()) damaged.add(id);
    return { known, open, damaged };
  }

  return {
    /** The oldest first. */
    open: (): readonly Approval[] => inspect().open,

    hasOpen: (taskId: string) => selectForTask.get(taskId) !== undefined,

    /**
     * Deletes what can't be trusted. Returns the others, how many were damaged,
     * and the latest time that was seen. `isOver` knows those that have ended
     * since the start, in case all of it was put back together.
     */
    repair(isOver?: (id: string) => boolean) {
      const { known, open, damaged } = inspect(isOver);
      for (const id of damaged) erase.run(id);
      if (!known || damaged.size > 0) {
        keepMarker({
          seen: known?.seen ?? EMPTY_APPROVALS.seen,
          open: open.map(({ id, revision }) => [id, revision]),
        });
      }
      return {
        open,
        // Without a marker nobody knows how many there were.
        damaged: known ? damaged.size : Math.max(1, damaged.size),
        seen: known?.seen ?? EMPTY_APPROVALS.seen,
      };
    },

    /** Remembers how late it is, to notice a clock that was set back. */
    see(seen: number): void {
      keepMarker({ seen, open: marker()?.open ?? [] });
    },

    add(given: Omit<Approval, 'revision'>): Approval {
      const added: Approval = { ...given, revision: 1 };
      insert.run(
        added.id,
        added.agentId,
        added.taskId,
        added.tool,
        added.scope,
        added.fileId,
        Number(added.test),
        added.state,
        added.reason,
        added.outcome,
        added.requestedAt,
        added.expiresAt,
        added.decidedAt,
        added.endedAt,
        added.revision,
        seal(added),
      );
      const { open } = marker() ?? EMPTY_APPROVALS;
      // While nothing was open, nobody followed the time.
      keepMarker({
        seen: added.requestedAt,
        open: [...open, [added.id, added.revision]],
      });
      return added;
    },

    /** Only from exactly this state. Otherwise it throws, and nothing counts. */
    change(
      before: Approval,
      change: Partial<
        Pick<
          Approval,
          'state' | 'reason' | 'outcome' | 'decidedAt' | 'endedAt' | 'details'
        >
      >,
    ): Approval {
      const after: Approval = {
        ...before,
        ...change,
        revision: before.revision + 1,
      };
      if (!isOpen(after)) delete after.details;
      const { changes } = update.run(
        after.state,
        after.reason,
        after.outcome,
        after.decidedAt,
        after.endedAt,
        after.revision,
        seal(after),
        after.id,
        before.revision,
      );
      if (Number(changes) !== 1) throw new Error('The request has changed');
      const { seen, open } = marker() ?? EMPTY_APPROVALS;
      const others = open.filter(([id]) => id !== after.id);
      keepMarker({
        seen,
        open: isOpen(after) ? [...others, [after.id, after.revision]] : others,
      });
      return after;
    },

    /** What is over, the latest first, without its details. */
    history: (): readonly Approval[] =>
      selectOver.all().flatMap((row) => read(row) ?? []),

    /** Returns how many were deleted. */
    deleteUntil: (time: number) => Number(eraseOld.run(time).changes),
  };
}

export type ApprovalStore = ReturnType<typeof createApprovalStore>;
