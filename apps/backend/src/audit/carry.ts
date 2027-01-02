import { DatabaseSync } from 'node:sqlite';
import type { Cipher } from '../storage/cipher.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { endApprovals } from '../supervision/endApprovals.ts';
import { createAudit } from './audit.ts';
import type { AuditEvent, KeptLog } from './events.ts';

interface Row {
  sequence: number;
  at: number;
  content: Uint8Array;
}

const rowsOf = ({ database }: Storage) =>
  database
    .prepare('SELECT sequence, at, content FROM audit_events ORDER BY sequence')
    .all() as unknown as Row[];

/** Puts exactly the log of one database into the other. */
function replaceLog(from: Storage, { database }: Storage): void {
  const state = from.database.prepare('SELECT content FROM audit_state').get();
  const insert = database.prepare(
    'INSERT INTO audit_events (sequence, at, content) VALUES (?, ?, ?)',
  );
  database.exec('DELETE FROM audit_events; DELETE FROM audit_state');
  for (const { sequence, at, content } of rowsOf(from)) {
    insert.run(sequence, at, content);
  }
  database
    .prepare('INSERT INTO audit_state (id, content) VALUES (1, ?)')
    .run(state?.content as Uint8Array);
}

/**
 * Keeps the present audit log when older data comes back, so that nobody can
 * get rid of entries by restoring. Nothing else ever brings entries from one
 * database to another. Usually the older log is the beginning of the present
 * one. If it has entries that the present one doesn't know, both are kept: the
 * present ones then follow with new numbers and their own times. Logs of
 * another office, with another key, are never mixed.
 */
function carry(from: Storage, to: Storage, now: () => number): KeptLog {
  if (from.cipher.keyId !== to.cipher.keyId) return 'restored';
  const present = createAudit({ storage: from, now });
  // Records damage first, so that it comes along.
  present.check();
  const rows = rowsOf(from);
  const first = rows[0]?.sequence ?? Infinity;
  const known = new Map(rows.map((row) => [row.sequence, row]));
  const isSame = (one: Row, other: Row | undefined) =>
    other !== undefined &&
    one.at === other.at &&
    Buffer.from(one.content).equals(other.content);
  const older = rowsOf(to);
  const isBeginning = older.every(
    (row) => row.sequence < first || isSame(row, known.get(row.sequence)),
  );
  return inTransaction(to.database, () => {
    if (rows.length > 0 && isBeginning) {
      replaceLog(from, to);
      return 'present';
    }
    const before = new Map(older.map((row) => [row.sequence, row]));
    const log = createAudit({ storage: to, now });
    for (const { sequence, at, event } of present.entries()) {
      const row = known.get(sequence);
      if (row && !isSame(row, before.get(sequence))) log.append(event, at);
    }
    return 'joined';
  });
}

/**
 * Keeps the present log in the data that replace it, and adds what happened.
 * Restoring works without that too: then the log of the restored data counts.
 */
export function carryAudit(
  from: Storage | undefined,
  to: Storage,
  eventFor: (log: KeptLog) => AuditEvent,
  {
    now = Date.now,
    onProblem,
  }: { now?: () => number; onProblem?: (problem: string) => void } = {},
): KeptLog {
  let log: KeptLog = 'restored';
  try {
    if (from) log = carry(from, to, now);
  } catch {
    onProblem?.(
      'The present audit log could not be kept. The one of the restored data counts',
    );
  }
  try {
    createAudit({ storage: to, now }).append(eventFor(log));
  } catch {
    onProblem?.('The restore could not be written to the audit log');
  }
  return log;
}

/**
 * The same for a copy from before an upgrade, as files. Undefined if the copy
 * is from before there was an audit log.
 */
export function carryIntoCopy(
  present: string,
  copy: string,
  cipher: Cipher,
  onProblem?: (problem: string) => void,
): KeptLog | undefined {
  const opened: DatabaseSync[] = [];
  const open = (path: string): Storage => {
    const database = new DatabaseSync(path);
    opened.push(database);
    return { database, cipher };
  };
  try {
    const to = open(copy);
    const from = open(present);
    // Nothing that was approved or asked then counts now, in neither of them.
    endApprovals(to, Date.now, { recorded: false });
    try {
      endApprovals(from, Date.now, { recorded: true });
    } catch {
      onProblem?.('Open requests could not be withdrawn in the earlier data');
    }
    const hasLog = to.database
      .prepare("SELECT 1 FROM sqlite_schema WHERE name = 'audit_state'")
      .get();
    if (!hasLog) return undefined;
    return carryAudit(from, to, (log) => ({ type: 'copy-restored', log }), {
      ...(onProblem && { onProblem }),
    });
  } finally {
    for (const database of opened) database.close();
  }
}
