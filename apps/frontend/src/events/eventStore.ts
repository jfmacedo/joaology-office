import type {
  Activity,
  AgentEvent,
  AiProblem,
  ApprovalEvent,
  FileEvent,
  MeetingEvent,
  MeetingProblem,
  MemoryEvent,
  TaskEvent,
  TaskProblem,
} from '@office/shared';
import type { Messages } from '../i18n/en-GB.ts';
import type { BackendState } from '../services/health.ts';

/** Why something appears in the activity feed. The filters use the same words. */
export type ActivityKind =
  | 'task'
  | 'conversation'
  | 'meeting'
  | 'approval'
  | 'file'
  | 'memory'
  | 'system';

export type Level = 'info' | 'success' | 'warning' | 'error';

/** What happened. The words are in the translations. */
export type EventId = keyof Messages['events'];

const LEVELS: Record<Activity['event'], Level> = {
  'request-queued': 'info',
  'request-started': 'info',
  'request-answered': 'success',
  'request-cancelled': 'warning',
  'request-failed': 'error',
  'task-created': 'info',
  'task-queued': 'info',
  'task-started': 'info',
  'task-completed': 'success',
  'task-failed': 'error',
  'task-cancelled': 'warning',
  'task-held': 'warning',
  'task-recovered': 'info',
  'task-interrupted': 'warning',
  'task-planned': 'warning',
  'task-unclear': 'warning',
  'task-plan-accepted': 'success',
  'task-plan-rejected': 'info',
  'task-delegated': 'info',
  'task-parts-ended': 'warning',
  'task-report-queued': 'info',
  'task-report-approved': 'info',
  'task-completed-partly': 'warning',
  'task-ready': 'info',
  'task-blocked': 'warning',
  'meeting-created': 'info',
  'meeting-proposed': 'warning',
  'meeting-started': 'info',
  'meeting-spoke': 'info',
  'meeting-remarked': 'info',
  'meeting-answered': 'info',
  'meeting-answer-skipped': 'info',
  'meeting-your-turn': 'warning',
  'meeting-stopped': 'warning',
  'meeting-held': 'warning',
  'meeting-interrupted': 'warning',
  'meeting-blocked': 'warning',
  'meeting-completed': 'success',
  'meeting-cancelled': 'warning',
  'meeting-tasks-added': 'success',
  'file-added': 'success',
  'file-changed': 'info',
  'file-deleted': 'info',
  'memory-suggested': 'info',
  'memory-saved': 'success',
  'memory-changed': 'info',
  'memory-deleted': 'info',
  'memory-refused': 'info',
  'approval-requested': 'warning',
  'approval-approved': 'success',
  'approval-denied': 'info',
  'approval-expired': 'info',
  'approval-cancelled': 'info',
  'office-paused': 'warning',
  'office-resumed': 'success',
  'backup-created': 'success',
  'backup-failed': 'error',
  'backup-restored': 'success',
  'restore-failed': 'error',
};

interface Entry {
  id: number;
  /** Milliseconds since 1970, of the latest time it happened. */
  at: number;
  kind: ActivityKind;
  level: Level;
  /** How often it happened in a row. */
  count: number;
}

/** Something that really happened. Demo content must never be added here. */
export type ActivityEntry =
  | (Entry & { event: EventId; agentId?: undefined })
  /** What the CEO did with a file. Its name is only with the file itself. */
  | (Entry & { event: FileEvent; fileId: string; agentId?: undefined })
  /** What the CEO did with a memory, or a suggestion. Without its words. */
  | (Entry & {
      event: MemoryEvent;
      ownerId: string | null;
      agentId?: undefined;
    })
  /** What an employee did, and why it failed. */
  | (Entry & { event: AgentEvent; agentId: string; problem?: AiProblem })
  /** What happened to a task. Its title is only with the task itself. */
  | (Entry & {
      event: TaskEvent;
      agentId: string;
      taskId: string;
      problem?: TaskProblem;
    })
  /** What happened in a meeting. Its words are only in the meeting itself. */
  | (Entry & {
      event: MeetingEvent;
      agentId: string;
      meetingId: string;
      problem?: MeetingProblem;
    })
  /** What an employee asked for, and what the CEO decided. */
  | (Entry & { event: ApprovalEvent; agentId: string; test: boolean });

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

/** For the feed. The backend's own ID is no longer needed. */
function entryOf(reported: Activity, id: number): ActivityEntry {
  const { at } = reported;
  const base = { id, at, level: LEVELS[reported.event], count: 1 };
  if ('fileId' in reported) {
    const { event, fileId } = reported;
    return { ...base, kind: 'file', event, fileId };
  }
  if ('ownerId' in reported) {
    const { event, ownerId } = reported;
    return { ...base, kind: 'memory', event, ownerId };
  }
  if (!('agentId' in reported)) {
    return { ...base, kind: 'system', event: reported.event };
  }
  const { agentId } = reported;
  if ('test' in reported) {
    const { event, test } = reported;
    return { ...base, kind: 'approval', event, agentId, test };
  }
  if ('meetingId' in reported) {
    const { event, meetingId, problem } = reported;
    return {
      ...base,
      kind: 'meeting',
      event,
      agentId,
      meetingId,
      ...(problem && { problem }),
    };
  }
  if ('taskId' in reported) {
    const { event, taskId, problem } = reported;
    return {
      ...base,
      kind: 'task',
      event,
      agentId,
      taskId,
      ...(problem && { problem }),
    };
  }
  const { event, problem } = reported;
  return {
    ...base,
    kind: 'conversation',
    event,
    agentId,
    ...(problem && { problem }),
  };
}

/** Keeps events only while the page is open. */
export function createEventStore(now: () => number = Date.now) {
  let state: EventState = { activity: [], notices: [] };
  let nextId = 1;
  let backend: BackendState | undefined;
  /** What the backend has already reported, for a repeated snapshot. */
  let known = new Set<string>();
  const listeners = new Set<() => void>();

  const update = (change: Partial<EventState>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  const record = (entry: {
    kind: ActivityKind;
    level: Level;
    event: EventId;
  }) => {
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
    /** Each one is added once, however often it is reported. */
    addActivity: (reported: readonly Activity[]) => {
      const added = reported.filter(({ id }) => !known.has(id));
      if (added.length === 0) return;
      const entries = added.map((one) => entryOf(one, nextId++));
      // Not all remembered ones can be needed again.
      known = new Set([...known, ...added.map(({ id }) => id)].slice(-1_000));
      const activity = [...entries.toReversed(), ...state.activity]
        .toSorted((one, other) => other.at - one.at)
        .slice(0, MAX_ACTIVITY);
      update({ activity });
      // The CEO should know this also when the feed is closed.
      for (const { event } of added) {
        if (event === 'backup-failed' || event === 'restore-failed') {
          notify({ key: event, level: 'error', event });
        }
        if (event === 'backup-restored') {
          notify({ key: event, level: 'success', event });
        }
      }
    },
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
