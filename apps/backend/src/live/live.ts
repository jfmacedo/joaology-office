import type {
  Activity,
  AgentActivity,
  AgentEvent,
  AiProblem,
  ApprovalActivity,
  BackupActivity,
  ControlActivity,
  FileActivity,
  LiveEvent,
  MeetingActivity,
  MemoryActivity,
  TaskActivity,
} from '@office/shared';
import { randomUUID } from 'node:crypto';

/** The interface shows no more than this either. */
const MOST_ACTIVITY = 200;

/** Without the ID and the time, which are added here. */
type New<One> = Omit<One, 'id' | 'at'>;

/** What a page has to know at once when it opens. */
type LiveState = Omit<
  Extract<LiveEvent, { type: 'snapshot' }>,
  'type' | 'activity'
>;

/**
 * Passes on what happens to every open page. Keeps the latest activity in
 * memory for pages that open later: who and when, but never what was said or
 * asked for.
 */
export function createLive(state: () => LiveState) {
  let activity: Activity[] = [];
  const listeners = new Set<(event: LiveEvent) => void>();

  const publish = (event: LiveEvent) => {
    for (const listener of listeners) listener(event);
  };

  const add = (
    happened:
      | New<AgentActivity>
      | New<TaskActivity>
      | New<FileActivity>
      | New<MemoryActivity>
      | New<MeetingActivity>
      | New<ApprovalActivity>
      | New<ControlActivity>
      | New<BackupActivity>,
  ) => {
    const added: Activity = { id: randomUUID(), at: Date.now(), ...happened };
    activity = [...activity, added].slice(-MOST_ACTIVITY);
    publish({ type: 'activity', activity: added });
  };

  return {
    publish,
    add,

    subscribe(listener: (event: LiveEvent) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    snapshot: (): LiveEvent => ({ type: 'snapshot', ...state(), activity }),

    record(agentId: string, event: AgentEvent, problem?: AiProblem) {
      add({ agentId, event, ...(problem && { problem }) });
    },
  };
}

export type Live = ReturnType<typeof createLive>;
