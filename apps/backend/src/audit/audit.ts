import { inTransaction, type Storage } from '../storage/database.ts';
import {
  auditPlace,
  auditStatePlace,
  EMPTY_AUDIT,
  type AuditState,
} from '../storage/migrations.ts';
import { readAuditEvent, type AuditEvent } from './events.ts';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** Entries are deleted when they are this old. */
export const AUDIT_RETENTION = 90 * DAY;
/** All entries get a multiple of this length, which says less about them. */
const BLOCK = 128;

export interface AuditEntry {
  sequence: number;
  at: number;
  event: AuditEvent;
}

/** What doesn't fit. All zero and false if the log is complete. */
export interface AuditDamage {
  /** Entries that are there, but were not written like this by the office. */
  changed: number;
  /** Numbers between the first and the last entry without an entry. */
  missing: number;
  /** Entries with a number that the log never gave, or no longer has. */
  foreign: number;
  /** The marker for the first and last number was lost, changed or put back. */
  marker: boolean;
}

interface AuditOptions {
  storage: Storage;
  now?: () => number;
  /** Only numbers, never what an entry says. */
  onProblem?: ((problem: string) => void) | undefined;
}

interface Row {
  sequence: number;
  at: number;
  /** Undefined if the seal is broken. */
  text: string | undefined;
}

interface Found {
  state: AuditState;
  /** In the order of their numbers, also changed ones, but no foreign ones. */
  rows: readonly Row[];
  foreign: readonly number[];
  changed: readonly number[];
  missing: readonly number[];
  marker: boolean;
}

const isNumber = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;

function readState(text: string): AuditState | undefined {
  const value = JSON.parse(text) as Partial<AuditState>;
  const { first, last, known } = value;
  return isNumber(first) &&
    isNumber(last) &&
    first > 0 &&
    last >= first - 1 &&
    Array.isArray(known) &&
    known.every(
      (range) =>
        Array.isArray(range) && range.length === 2 && range.every(isNumber),
    )
    ? { first, last, known }
    : undefined;
}

/** Numbers in order, as ranges. */
function toRanges(numbers: Iterable<number>): [number, number][] {
  const ranges: [number, number][] = [];
  for (const one of [...numbers].toSorted((a, b) => a - b)) {
    const range = ranges.at(-1);
    if (range && one <= range[1] + 1) range[1] = one;
    else ranges.push([one, one]);
  }
  return ranges;
}

const isIn = (ranges: AuditState['known'], one: number) =>
  ranges.some(([from, to]) => from <= one && one <= to);

/**
 * The audit log: what was decided and refused, by number and time. Each entry
 * is encrypted and bound to both. A marker, encrypted too, knows the first and
 * the last number. So a changed, exchanged or missing entry is noticed, also
 * at the beginning and the end. What is noticed becomes an entry itself.
 */
export function createAudit({
  storage: { database, cipher },
  now = Date.now,
  onProblem,
}: AuditOptions) {
  // A number that JavaScript can't hold would stop the reading.
  const select = database.prepare(
    `SELECT sequence, iif(at BETWEEN 0 AND ${String(Number.MAX_SAFE_INTEGER)}, at, -1) AS at,
       content
     FROM audit_events WHERE sequence BETWEEN 1 AND ? ORDER BY sequence`,
  );
  const selectOne = database.prepare(
    'SELECT 1 FROM audit_events WHERE sequence = ?',
  );
  const insert = database.prepare(
    'INSERT INTO audit_events (sequence, at, content) VALUES (?, ?, ?)',
  );
  const remove = database.prepare(
    'DELETE FROM audit_events WHERE sequence BETWEEN ? AND ?',
  );
  const removeImpossible = database.prepare(
    'DELETE FROM audit_events WHERE sequence NOT BETWEEN 1 AND ?',
  );
  const countImpossible = database.prepare(
    `SELECT count(*) AS count FROM audit_events
     WHERE sequence NOT BETWEEN 1 AND ?`,
  );
  const selectState = database.prepare('SELECT content FROM audit_state');
  const saveState = database.prepare(
    `INSERT INTO audit_state (id, content) VALUES (1, ?)
     ON CONFLICT (id) DO UPDATE SET content = excluded.content`,
  );
  let checkedAt = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  /** Also as a part of something larger, which then needs the entry too. */
  const together = <Result>(work: () => Result): Result =>
    database.isTransaction ? work() : inTransaction(database, work);

  function loadState(): AuditState | undefined {
    try {
      return readState(
        cipher.open(auditStatePlace, selectState.get()?.content),
      );
    } catch {
      return undefined;
    }
  }

  const keepState = (state: AuditState) =>
    saveState.run(cipher.seal(auditStatePlace, JSON.stringify(state)));

  function openRow(row: Record<string, unknown>): Row {
    const sequence = Number(row.sequence);
    const at = Number(row.at);
    try {
      const text = cipher.open(auditPlace(sequence, at), row.content);
      return { sequence, at, text };
    } catch {
      return { sequence, at, text: undefined };
    }
  }

  /** Looks at everything, and changes nothing. */
  function inspect(): Found {
    const all: Row[] = [];
    for (const row of select.iterate(Number.MAX_SAFE_INTEGER)) {
      all.push(openRow(row));
    }
    const intact = all.filter(({ text }) => text !== undefined);
    const saved = loadState();
    const newest = intact.at(-1)?.sequence ?? 0;
    const state: AuditState = saved
      ? { ...saved, last: Math.max(saved.last, newest) }
      : {
          ...EMPTY_AUDIT,
          first: intact[0]?.sequence ?? EMPTY_AUDIT.first,
          last: newest,
        };
    const { first, last } = state;
    const isInside = ({ sequence }: Row) =>
      first <= sequence && sequence <= last;
    const rows = all.filter(isInside);
    const missing: number[] = [];
    let next = first;
    for (const { sequence } of [...rows, { sequence: last + 1 }]) {
      for (; next < sequence; next++) missing.push(next);
      next = sequence + 1;
    }
    return {
      state,
      rows,
      foreign: all.filter((row) => !isInside(row)).map((row) => row.sequence),
      changed: rows
        .filter(({ text }) => text === undefined)
        .map(({ sequence }) => sequence),
      missing,
      // An entry after the last one: an older marker was put back.
      marker: saved?.last !== last,
    };
  }

  const impossible = () =>
    Number(countImpossible.get(Number.MAX_SAFE_INTEGER)?.count);

  /**
   * Records damage that wasn't known yet, and makes the log usable again.
   * Changed entries stay as they are. Returns what is in order now.
   */
  function settle(found = inspect()): Pick<Found, 'state' | 'rows'> {
    const { state, rows } = found;
    const isNew = (sequence: number) => !isIn(state.known, sequence);
    const changed = found.changed.filter(isNew);
    const missing = found.missing.filter(isNew);
    const foreign = found.foreign.length + impossible();
    if (changed.length + missing.length + foreign === 0 && !found.marker) {
      return { state, rows };
    }
    for (const sequence of found.foreign) remove.run(sequence, sequence);
    removeImpossible.run(Number.MAX_SAFE_INTEGER);
    keepState({
      ...state,
      known: toRanges([...found.changed, ...found.missing]),
    });
    append({
      type: 'audit-damaged',
      changed: changed.length,
      missing: missing.length,
      foreign,
      marker: Number(found.marker),
    });
    const { state: after, rows: present } = inspect();
    return { state: after, rows: present };
  }

  /**
   * Deletes only from the beginning, so there is never a hole. Only times with
   * an unbroken seal count. An entry from the future was written with a wrong
   * clock: it goes as soon as a later one is old enough. An entry that is too
   * old, but comes after a younger one, waits for that one.
   */
  function clean({ state, rows }: Pick<Found, 'state' | 'rows'>): number {
    const time = now();
    let upTo = state.first - 1;
    for (const { sequence, at, text } of rows) {
      if (text === undefined || at > time) continue;
      if (at > time - AUDIT_RETENTION) break;
      upTo = sequence;
    }
    const removed = upTo - state.first + 1;
    if (removed === 0) return 0;
    remove.run(state.first, upTo);
    keepState({
      first: upTo + 1,
      last: state.last,
      known: state.known.flatMap(([from, to]): [number, number][] =>
        to > upTo ? [[Math.max(from, upTo + 1), to]] : [],
      ),
    });
    return removed;
  }

  /**
   * Saves an entry. Inside a transaction, both are saved or neither. Throws if
   * it holds anything that is not allowed, and never says what that was.
   */
  function append(event: AuditEvent): void {
    const checked = readAuditEvent(event);
    if (!checked) throw new Error('This can not be an entry of the audit log');
    const text = JSON.stringify(checked);
    const padded = text.padEnd(Math.ceil(text.length / BLOCK) * BLOCK);
    together(() => {
      let state = loadState();
      if (!state || selectOne.get(state.last + 1)) ({ state } = settle());
      const sequence = state.last + 1;
      const at = now();
      insert.run(sequence, at, cipher.seal(auditPlace(sequence, at), padded));
      keepState({ ...state, last: sequence });
    });
  }

  function damage(): AuditDamage {
    const { changed, missing, foreign, marker } = inspect();
    return {
      changed: changed.length,
      missing: missing.length,
      foreign: foreign.length + impossible(),
      marker,
    };
  }

  /** Finds damage first, so that deleting can't hide it. */
  function check(): number {
    const removed = together(() => clean(settle()));
    checkedAt = now();
    const { changed, missing } = damage();
    if (changed + missing > 0) {
      onProblem?.(
        `Entries were changed (${String(changed)}) or are missing (${String(missing)})`,
      );
    }
    return removed;
  }

  /** The office also works without it. */
  function tryCheck(): void {
    try {
      check();
      if (loadState()?.last === 0) append({ type: 'audit-started' });
    } catch {
      onProblem?.('The audit log could not be checked');
    }
  }

  return {
    append,
    damage,
    /** Records damage and deletes what is too old. Returns how many. */
    check,

    /** Those with an unbroken seal, the oldest first. */
    entries: (): AuditEntry[] =>
      inspect().rows.flatMap(({ sequence, at, text }) => {
        const event =
          text === undefined ? undefined : readAuditEvent(JSON.parse(text));
        return event ? [{ sequence, at, event }] : [];
      }),

    /** Checks now and once a day. Looks every hour, because a Mac sleeps. */
    start(): void {
      tryCheck();
      timer = setInterval(() => {
        // Also if the clock was set back.
        if (Math.abs(now() - checkedAt) >= DAY) tryCheck();
      }, HOUR);
      timer.unref();
    },
    stop(): void {
      clearInterval(timer);
    },
  };
}

export type Audit = ReturnType<typeof createAudit>;
