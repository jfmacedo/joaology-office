import {
  isRetentionRules,
  RETENTION_KINDS,
  type ApiErrorCode,
  type RetentionPreview,
  type RetentionRequest,
  type RetentionRules,
  type RetentionState,
} from '@office/shared';
import { createHash } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Recorder } from '../audit/recorder.ts';
import type { Backups, OldBackup } from '../backups/backups.ts';
import type { Conversations } from '../conversations/conversations.ts';
import type { Live } from '../live/live.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { NOTHING_TO_STOP } from '../supervision/control.ts';
import { writePrivateFile } from '../storage/files.ts';
import { conversationPlace } from '../storage/migrations.ts';
import { RETENTION_FILE } from '../storage/restoreJournal.ts';
import type { Deletion, Found } from './deletion.ts';

const DAY = 24 * 60 * 60_000;
const CHECK_EVERY = 60 * 60_000;
/** The start of the office should not wait for it. */
const FIRST_CHECK = 2 * 60_000;
/**
 * After so long without a check, either the office was not used or the clock is
 * wrong. Nobody can say which, so the CEO confirms again before anything goes.
 */
const LONGEST_GAP = 30 * DAY;

interface RetentionOptions {
  /** The private folder of the office. */
  base: string;
  storage: Storage;
  audit: Recorder;
  deletion: Pick<
    Deletion,
    'finishedBefore' | 'erase' | 'emptyLog' | 'told' | 'named' | 'namesOf'
  >;
  conversations: Pick<Conversations, 'tellDeleted'>;
  backups: Pick<Backups, 'exclusively' | 'olderThan' | 'removeOlder'>;
  live: Pick<Live, 'publish'>;
  isPaused: () => boolean;
  isSetUp: () => boolean;
  /** What the pause has stopped has ended. */
  onHalted?: () => void;
  onProblem?: ((problem: string) => void) | undefined;
  now?: () => number;
  checkEvery?: number;
  firstCheck?: number;
}

interface Saved {
  rules: RetentionRules;
  /** The latest time at which it was checked whether something is too old. */
  seenAt: number;
}

type Row = Readonly<Record<string, unknown>>;

/** Everything that the rules would delete now. */
interface Expired {
  conversations: readonly Row[];
  work: Found;
  kept: number;
  /** Requests from before this time, and how many there are. */
  activityBefore: number;
  activity: number;
  backupsBefore: number;
  backups: readonly OldBackup[];
}

/**
 * Deletes by itself what is older than the CEO allows. It is off until the CEO
 * has seen what would go and has given the password. The rules are in an
 * encrypted file beside the database and in no backup, and every restore
 * removes it, so older data never comes back together with an older decision.
 */
export function createRetention({
  base,
  storage: { database, cipher },
  audit,
  deletion,
  conversations,
  backups,
  live,
  isPaused,
  isSetUp,
  onHalted = () => {},
  onProblem = () => {},
  now = Date.now,
  checkEvery = CHECK_EVERY,
  firstCheck = FIRST_CHECK,
}: RetentionOptions) {
  const path = join(base, RETENTION_FILE);
  const PLACE = ['retention', 'rules'];
  // Written to, or still being answered, is not old.
  const selectConversations = database.prepare(
    `SELECT id, title, version, updated_at FROM conversations
     WHERE updated_at < ? AND NOT EXISTS (SELECT 1 FROM conversation_turns
       WHERE conversation_id = conversations.id AND state = 'running')
     ORDER BY updated_at, rowid`,
  );
  const eraseConversations = database.prepare(
    `DELETE FROM conversations
     WHERE id IN (SELECT value FROM json_each(?))`,
  );
  const OLD_REQUESTS = `ai_requests
    WHERE started_at < ? AND status <> 'running'`;
  const countRequests = database.prepare(
    `SELECT count(*) AS count FROM ${OLD_REQUESTS}`,
  );
  const eraseRequests = database.prepare(`DELETE FROM ${OLD_REQUESTS}`);
  const timers: NodeJS.Timeout[] = [];

  /** Anything that isn't exactly what was saved means that it is off. */
  function read(): Saved | undefined {
    try {
      const sealed = Buffer.from(readFileSync(path, 'utf8'), 'base64');
      const { rules, seenAt } = JSON.parse(
        cipher.open(PLACE, sealed),
      ) as Partial<Saved>;
      return isRetentionRules(rules) && Number.isSafeInteger(seenAt)
        ? { rules, seenAt: Number(seenAt) }
        : undefined;
    } catch {
      return undefined;
    }
  }
  const save = (saved: Saved) => {
    const sealed = cipher.seal(PLACE, JSON.stringify(saved));
    writePrivateFile(path, sealed.toString('base64'), { replace: true });
  };

  /**
   * The start of a day, so that a preview stays true while it is being read.
   * Without a rule nothing is old enough.
   */
  function before(days: number | null): number {
    if (days === null) return 0;
    const day = new Date(now());
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - days);
    return day.getTime();
  }

  function findStored(rules: RetentionRules): Omit<Expired, 'backups'> {
    const activityBefore = before(rules.activity);
    const { found, kept } = deletion.finishedBefore(before(rules.work));
    return {
      conversations: selectConversations.all(before(rules.conversations)),
      work: found,
      kept,
      activityBefore,
      activity: Number(countRequests.get(activityBefore)?.count),
      backupsBefore: before(rules.backups),
    };
  }
  const find = async (rules: RetentionRules): Promise<Expired> => {
    const old = await backups.olderThan(before(rules.backups));
    return { ...findStored(rules), backups: old };
  };

  const digestOf = (rules: RetentionRules, expired: Expired) =>
    createHash('sha256')
      .update(
        JSON.stringify([
          RETENTION_KINDS.map((kind) => rules[kind]),
          [
            expired.conversations,
            expired.work.tasks,
            expired.work.meetings,
          ].map((rows) =>
            rows.map(({ id, version, updated_at }) => [
              id,
              version,
              updated_at,
            ]),
          ),
          expired.activity,
          expired.kept,
          expired.backups.map(({ id }) => id),
        ]),
      )
      .digest('hex');

  /** In one transaction with its entries in the audit log. */
  function eraseStored({
    conversations: old,
    work,
    activity,
    activityBefore,
  }: Omit<Expired, 'backups'>): void {
    if (old.length > 0) {
      eraseConversations.run(JSON.stringify(old.map(({ id }) => id)));
    }
    deletion.erase(work);
    if (activity > 0) eraseRequests.run(activityBefore);
    for (const [data, count] of [
      ['conversations', old.length],
      ['tasks', work.tasks.length],
      ['meetings', work.meetings.length],
      ['approvals', work.approvals.length],
      ['activity', activity],
    ] as const) {
      if (count === 0) continue;
      audit.demand({ type: 'data-deleted', data, count, automatic: 1 });
    }
  }

  function tell({
    conversations: old,
    work,
    activity,
  }: Omit<Expired, 'backups'>): void {
    if (
      old.length + work.tasks.length + work.meetings.length + activity ===
      0
    ) {
      return;
    }
    deletion.emptyLog();
    if (old.length > 0) {
      conversations.tellDeleted(old.map(({ id }) => String(id)));
    }
    if (work.tasks.length + work.meetings.length > 0) deletion.told(work);
    else if (activity > 0) live.publish({ type: 'figures' });
  }

  /** Only inside `exclusively`, so never during a backup or a restore. */
  async function clean(
    rules: RetentionRules,
    isStopped: () => boolean,
  ): Promise<void> {
    if (isStopped()) return;
    const stored = inTransaction(database, () => {
      const found = findStored(rules);
      eraseStored(found);
      return found;
    });
    tell(stored);
    await backups.removeOlder(stored.backupsBefore, isStopped);
  }

  /** The work that runs now, and whether the pause has stopped it. */
  let running: { halted: boolean } | undefined;
  let stops = NOTHING_TO_STOP;

  /** Never beside a backup or a restore. Undefined if one of them runs. */
  const alone = <Result>(
    work: (isStopped: () => boolean) => Promise<Result>,
  ): Promise<Result> | undefined =>
    backups.exclusively(async () => {
      const own = { halted: false };
      running = own;
      let isDone = false;
      try {
        const result = await work(() => own.halted || isPaused());
        isDone = true;
        return result;
      } finally {
        running = undefined;
        if (own.halted) {
          stops = {
            stopped: Number(isDone),
            pending: 0,
            unconfirmed: !isDone,
          };
          onHalted();
        }
      }
    });

  function turnOff(reason?: 'clock_changed'): void {
    const wasOn = read() !== undefined;
    rmSync(path, { force: true });
    if (wasOn) {
      audit.record({ type: 'retention-disabled', ...(reason && { reason }) });
    }
  }

  async function check(): Promise<void> {
    if (isPaused() || !isSetUp()) return;
    const saved = read();
    if (!saved) return;
    if (now() - saved.seenAt > LONGEST_GAP) {
      turnOff('clock_changed');
      return;
    }
    // Something else is going on. The next check is soon enough.
    await alone(async (isStopped) => {
      save({ ...saved, seenAt: Math.max(saved.seenAt, now()) });
      await clean(saved.rules, isStopped);
    });
  }
  const quietly = () => {
    check().catch(() => {
      onProblem('Old data could not be deleted. It is tried again');
    });
  };

  return {
    state: (): RetentionState => ({ rules: read()?.rules ?? null }),

    async preview(rules: RetentionRules): Promise<RetentionPreview> {
      const expired = await find(rules);
      const { work, activity, kept } = expired;
      return {
        digest: digestOf(rules, expired),
        conversations: deletion.named(expired.conversations, 'title', (id) =>
          conversationPlace(id, 'title'),
        ),
        ...deletion.namesOf(work),
        activity,
        kept,
        backups: expired.backups,
      };
    },

    /**
     * Turns the rules on, and deletes at once exactly what the preview has
     * shown. If that can't be recorded, nothing is deleted and it stays off.
     */
    async activate({
      rules,
      digest,
    }: Omit<RetentionRequest, 'password'>): Promise<ApiErrorCode | undefined> {
      const begun = alone(async (isStopped) => {
        const old = await backups.olderThan(before(rules.backups));
        if (isStopped()) return 'office_paused' as const;
        const stored = inTransaction(database, () => {
          const found = findStored(rules);
          const present = { ...found, backups: old };
          if (digestOf(rules, present) !== digest) return undefined;
          audit.demand({
            type: 'retention-enabled',
            count: RETENTION_KINDS.filter((kind) => rules[kind] !== null)
              .length,
          });
          eraseStored(found);
          save({ rules, seenAt: now() });
          return found;
        });
        if (!stored) return 'outdated' as const;
        tell(stored);
        try {
          await backups.removeOlder(stored.backupsBefore, isStopped);
        } catch {
          // The rules count, so the next check tries it again.
          onProblem('Old backups could not be deleted. It is tried again');
        }
        return undefined;
      });
      return begun ? await begun : 'backup_busy';
    },

    turnOff: () => {
      turnOff();
    },

    check,

    /** For the emergency pause. It ends before the next backup it would delete. */
    halt() {
      stops = { ...NOTHING_TO_STOP, pending: Number(running !== undefined) };
      if (running) running.halted = true;
    },
    stops: () => stops,

    /** Only once this is certainly the only backend. */
    start() {
      timers.push(
        setTimeout(quietly, firstCheck),
        setInterval(quietly, checkEvery),
      );
      for (const timer of timers) timer.unref();
    },
    stop() {
      for (const timer of timers) clearTimeout(timer);
    },
  };
}

export type Retention = ReturnType<typeof createRetention>;
