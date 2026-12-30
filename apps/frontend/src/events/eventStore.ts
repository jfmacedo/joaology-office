import type { Messages } from '../i18n/en-GB.ts';
import type { BackendState } from '../services/health.ts';

/** Why something appears in the activity feed. The filters use the same words. */
export type ActivityKind =
  'task' | 'conversation' | 'meeting' | 'approval' | 'system';

export type Level = 'info' | 'success' | 'warning' | 'error';

/** What happened. The words are in the translations. */
export type EventId = keyof Messages['events'];

/** Something that really happened. Demo content must never be added here. */
export interface ActivityEntry {
  id: number;
  /** Milliseconds since 1970, of the latest time it happened. */
  at: number;
  kind: ActivityKind;
  level: Level;
  event: EventId;
  /** How often it happened in a row. */
  count: number;
}

export interface Notice {
  id: number;
  /** Notices with the same key are shown once, with a count. */
  key: string;
  at: number;
  level: Level;
  event: EventId;
  count: number;
  read: boolean;
  /** An example, not something that happened. */
  demo: boolean;
}

export interface EventState {
  /** Newest first, like the notices. */
  activity: readonly ActivityEntry[];
  notices: readonly Notice[];
}

/** Older ones are dropped, so a long session uses no more memory. */
export const MAX_ACTIVITY = 200;
export const MAX_NOTICES = 50;

const EXAMPLES: readonly Pick<Notice, 'key' | 'level' | 'event'>[] = [
  { key: 'demo-approval', level: 'warning', event: 'demo-approval' },
  { key: 'demo-completed', level: 'success', event: 'demo-completed' },
  { key: 'demo-failed', level: 'error', event: 'demo-failed' },
];

/** Keeps events only while the page is open. */
export function createEventStore(now: () => number = Date.now) {
  let state: EventState = { activity: [], notices: [] };
  let nextId = 1;
  let backend: BackendState | undefined;
  const listeners = new Set<() => void>();

  const update = (change: Partial<EventState>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  const record = (entry: Pick<ActivityEntry, 'kind' | 'level' | 'event'>) => {
    const [latest, ...older] = state.activity;
    const repeated =
      latest?.kind === entry.kind &&
      latest.level === entry.level &&
      latest.event === entry.event;
    const added = {
      ...entry,
      id: repeated ? latest.id : nextId++,
      at: now(),
      count: repeated ? latest.count + 1 : 1,
    };
    const rest = repeated ? older : state.activity;
    update({ activity: [added, ...rest].slice(0, MAX_ACTIVITY) });
  };

  const notify = (
    notice: Pick<Notice, 'key' | 'level' | 'event'>,
    demo = false,
  ) => {
    const earlier = state.notices.find(({ key }) => key === notice.key);
    const added = {
      ...notice,
      demo,
      id: earlier?.id ?? nextId++,
      at: now(),
      count: (earlier?.count ?? 0) + 1,
      read: false,
    };
    const rest = state.notices.filter((one) => one !== earlier);
    update({ notices: [added, ...rest].slice(0, MAX_NOTICES) });
  };

  /** A system event that the owner should also be told about. */
  const announce = (level: Level, event: EventId, key: string = event) => {
    record({ kind: 'system', level, event });
    notify({ key, level, event });
  };

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,
    record,
    notify,
    /** Takes every check, but only a change is an event. */
    reportBackend: (next: BackendState) => {
      const before = backend;
      if (next === before) return;
      backend = next;
      if (next === 'unavailable') {
        // The same problem for the owner, so they share one notice.
        announce(
          'error',
          before ? 'backend-lost' : 'backend-unavailable',
          'backend-unavailable',
        );
      } else if (before) {
        announce('success', 'backend-restored');
      } else {
        // Normal at the start, so it needs no notification.
        record({
          kind: 'system',
          level: 'success',
          event: 'backend-connected',
        });
      }
    },
    reportViewFailure: () => {
      announce('error', 'view-unavailable');
    },
    reportCharactersFailure: () => {
      announce('error', 'characters-unavailable');
    },
    showExamples: () => {
      for (const example of EXAMPLES) notify(example, true);
    },
    markRead: (id: number) => {
      update({
        notices: state.notices.map((one) =>
          one.id === id ? { ...one, read: true } : one,
        ),
      });
    },
    markAllRead: () => {
      update({
        notices: state.notices.map((one) => ({ ...one, read: true })),
      });
    },
    clearNotices: () => {
      update({ notices: [] });
    },
  };
}

export const eventStore = createEventStore();
