import { randomUUID } from 'node:crypto';
import {
  STOP_PARTS,
  type Control,
  type StopLine,
  type StopPart,
} from '@office/shared';
import type { Ai } from '../ai/ai.ts';
import type { Recorder } from '../audit/recorder.ts';
import type { Auth } from '../auth/auth.ts';
import type { Live } from '../live/live.ts';
import type { Pause, PauseStore } from './pauseFile.ts';

/** Milliseconds between looks for a pause from the terminal. */
const CHECK_EVERY = 1_000;
/** Milliseconds until what could not be saved is tried again. */
const RETRY_EVERY = 5_000;

/** What is known about one part, without its name. */
export type Stopping = Omit<StopLine, 'part'>;
export const NOTHING_TO_STOP: Stopping = {
  stopped: 0,
  pending: 0,
  unconfirmed: false,
};

/** Those whose end has to be saved in the database, in this order. */
const SAVED = ['approvals', 'tasks', 'meetings'] as const;
type SavedPart = (typeof SAVED)[number];
/** Undefined if it could not be saved. */
type Count = number | undefined;

interface ControlOptions {
  ai: Pick<Ai, 'pause' | 'resume' | 'stops'>;
  /** Of old data, by itself. */
  deletion: { halt: () => void; stops: () => Stopping };
  /** Each stops everything of its kind and can be repeated without harm. */
  parts: Readonly<Record<SavedPart, () => Count>>;
  auth: Pick<Auth, 'signOutEverywhere' | 'finishSignOut'>;
  store: PauseStore;
  live: Pick<Live, 'publish' | 'add'>;
  audit: Recorder;
  /**
   * Whether writing to a blocked database should give up soon, so that it
   * can't hold up the rest. Until what has to be saved is saved.
   */
  hurry?: (isUrgent: boolean) => void;
}

/** One part that fails must never keep the others from stopping. */
function attempt<Result>(work: () => Result): Result | undefined {
  try {
    return work();
  } catch {
    return undefined;
  }
}

/**
 * The emergency pause. Only the CEO uses it, and no agent can reach it. First
 * everything that runs is told to stop, then the pause is saved, and only then
 * everything that needs the database.
 */
export function createControl({
  ai,
  deletion,
  parts,
  auth,
  store,
  live,
  audit,
  hurry = () => {},
}: ControlOptions) {
  const kept = store.load();
  let control: Control = kept ?? { paused: false };
  /** From before a restart, which has ended what was still running. */
  const earlier = new Map<StopPart, Stopping>();
  const lines = new Map<StopPart, Stopping>();
  for (const { part, stopped, pending, unconfirmed } of kept?.report ?? []) {
    // Nobody has seen how the pending ones have ended.
    const line = {
      stopped,
      pending: 0,
      unconfirmed: unconfirmed || pending > 0,
    };
    earlier.set(part, line);
    lines.set(part, line);
  }
  const isUnconfirmed = (part: StopPart) =>
    lines.get(part)?.unconfirmed === true;
  /** Said once for each pause. */
  let isWarned = STOP_PARTS.some(isUnconfirmed);
  const timers: NodeJS.Timeout[] = [];
  if (control.paused) ai.pause();

  /** Ends by itself after a while, so it is asked and not told. */
  function look(part: 'ai' | 'deletion', stops: () => Stopping): void {
    const now = attempt(stops) ?? { ...NOTHING_TO_STOP, unconfirmed: true };
    const before = earlier.get(part) ?? NOTHING_TO_STOP;
    lines.set(part, {
      stopped: before.stopped + now.stopped,
      pending: now.pending,
      unconfirmed: before.unconfirmed || now.unconfirmed,
    });
  }

  function settle(part: StopPart, count: Count): void {
    lines.set(part, {
      stopped: (lines.get(part)?.stopped ?? 0) + (count ?? 0),
      pending: 0,
      unconfirmed: count === undefined,
    });
  }

  const reportOf = (): StopLine[] =>
    STOP_PARTS.flatMap((part) => {
      const line = lines.get(part);
      return line ? [{ part, ...line }] : [];
    });

  /** Saves and shows how far it is, if that has changed. */
  function report(): void {
    if (!control.paused) return;
    look('ai', ai.stops);
    look('deletion', deletion.stops);
    attempt(() => {
      hurry(
        ['sessions' as const, ...SAVED].some(isUnconfirmed) ||
          [...lines.values()].some(({ pending }) => pending > 0),
      );
    });
    const { id, since, report: shown } = control;
    const pause = { paused: true, id, since } as const;
    const isSaved = !isUnconfirmed('state');
    lines.set('state', NOTHING_TO_STOP);
    if (isSaved && JSON.stringify(reportOf()) === JSON.stringify(shown)) return;
    try {
      store.save({ ...pause, report: reportOf() });
    } catch {
      lines.set('state', { ...NOTHING_TO_STOP, unconfirmed: true });
    }
    const next: Control = { ...pause, report: reportOf() };
    const isNews = JSON.stringify(next) !== JSON.stringify(control);
    control = next;
    if (isNews) attempt(() => live.publish({ type: 'control', control: next }));
    if (!isWarned && STOP_PARTS.some(isUnconfirmed)) {
      isWarned = true;
      audit.record({ type: 'stop-unconfirmed' });
    }
  }

  function begin(pause: Pause): void {
    control = pause;
    earlier.clear();
    lines.clear();
    isWarned = false;
    attempt(() => {
      hurry(true);
    });
    attempt(ai.pause);
    attempt(deletion.halt);
    // Without the report, which says that everything was told to stop.
    attempt(() => {
      store.save(pause);
    });
    attempt(() => live.publish({ type: 'control', control: pause }));
    attempt(() => live.add({ event: 'office-paused' }));
  }

  function stopParts(names: readonly SavedPart[] = SAVED): void {
    for (const part of names) settle(part, attempt(parts[part]));
  }

  const recordTerminal = () => {
    audit.record({ type: 'office-paused-in-terminal' });
  };

  /** A pause that the command has saved while the office runs. */
  function check(): void {
    if (control.paused) return;
    const found = attempt(store.load);
    if (!found) return;
    const { id, since, fromTerminal } = found;
    begin({ paused: true, id, since });
    stopParts();
    if (fromTerminal) recordTerminal();
    else audit.record({ type: 'office-paused' });
    report();
  }

  /** Only what is not certain yet. */
  function retry(): void {
    if (!control.paused) return;
    const open = SAVED.filter(isUnconfirmed);
    if (!STOP_PARTS.some(isUnconfirmed)) return;
    stopParts(open);
    if (isUnconfirmed('sessions')) settle('sessions', auth.finishSignOut());
    report();
  }

  return {
    state: () => control,

    /**
     * Never throws: the report says what could not be stopped or saved. When
     * pressed again, everything is told to stop once more.
     */
    pause({ signOut = false } = {}): void {
      const isNew = !control.paused;
      if (isNew) {
        begin({ paused: true, id: randomUUID(), since: Date.now() });
      }
      stopParts();
      if (signOut) settle('sessions', attempt(auth.signOutEverywhere));
      // Last, so that nothing has to wait for it before it stops.
      if (isNew) audit.record({ type: 'office-paused' });
      if (signOut) audit.record({ type: 'signed-out-everywhere' });
      report();
    },

    /**
     * Ends exactly the pause that the CEO has seen, and not a newer one.
     * Nothing that was stopped starts again. Returns why it was refused.
     */
    resume(id: string): 'outdated' | 'stop_unconfirmed' | undefined {
      if (!control.paused || control.id !== id) return 'outdated';
      retry();
      // In the database it still waits for its turn, and would just go on.
      if (SAVED.some(isUnconfirmed)) return 'stop_unconfirmed';
      // An error here keeps the office paused.
      store.clear();
      control = { paused: false };
      hurry(false);
      ai.resume();
      live.publish({ type: 'control', control });
      live.add({ event: 'office-resumed' });
      audit.record({ type: 'office-resumed' });
      return undefined;
    },

    /** Something that was told to stop has ended, or not in time. */
    follow: report,
    check,
    retry,

    /**
     * Once this is certainly the only backend, with what each part has stopped
     * at its own start.
     */
    start(held: Readonly<Record<SavedPart, Count>>): void {
      timers.push(
        setInterval(check, CHECK_EVERY),
        setInterval(retry, RETRY_EVERY),
      );
      for (const timer of timers) timer.unref();
      if (!control.paused) return;
      const isFirst = control.fromTerminal === true;
      for (const part of SAVED) settle(part, held[part]);
      // Otherwise they would be open again.
      if (isUnconfirmed('sessions')) {
        settle('sessions', attempt(auth.signOutEverywhere));
      }
      if (isFirst) recordTerminal();
      report();
    },
    stop(): void {
      for (const timer of timers) clearInterval(timer);
    },
  };
}

export type OfficeControl = ReturnType<typeof createControl>;
