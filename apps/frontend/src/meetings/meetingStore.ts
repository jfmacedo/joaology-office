import type { Meeting, MeetingLimits } from '@office/shared';
import { useSyncExternalStore } from 'react';
import { hrefOf } from '../app/navigation.ts';
import { loadMeetings, type MeetingFailure } from '../services/meetings.ts';

/** What is open above the list. */
type OpenDialog =
  { kind: 'new'; agentId?: string } | { kind: 'meeting' | 'edit'; id: string };

interface MeetingView {
  dialog?: OpenDialog | undefined;
}

export interface MeetingStoreState {
  /** Missing until the backend has answered. */
  meetings?: ReadonlyMap<string, Meeting> | undefined;
  /** Where older ended meetings begin. Missing if there are none. */
  older?: string | undefined;
  limits?: MeetingLimits | undefined;
  /** Who can be asked whether a meeting would help. */
  proposers: readonly string[];
  /** False while the meetings may have changed without being reported. */
  current: boolean;
  view: MeetingView;
}

const NEW: MeetingStoreState = { proposers: [], current: false, view: {} };

/** The meetings as the backend reports them. Nothing is saved in the browser. */
export function createMeetingStore() {
  let state = NEW;
  /** Changes when the connection is lost or the CEO signs out. */
  let connection = 0;
  /** Known from before the connection was lost. */
  let unsure: readonly string[] = [];
  const listeners = new Set<() => void>();

  const update = (change: Partial<MeetingStoreState>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  /** Older news about a meeting changes nothing. */
  const merge = (reported: readonly Meeting[]) => {
    const meetings = new Map(state.meetings);
    for (const meeting of reported) {
      const known = meetings.get(meeting.id);
      if (!known || known.version < meeting.version) {
        meetings.set(meeting.id, meeting);
      }
    }
    return meetings;
  };

  /** After connecting, because changes may have been missed. */
  async function load(): Promise<MeetingFailure | undefined> {
    const before = connection;
    const answer = await loadMeetings();
    if (before !== connection) return undefined;
    if (typeof answer === 'string') return answer;
    const meetings = merge(answer.meetings);
    // Whatever was deleted while nobody told this page is no longer listed.
    for (const id of unsure) {
      if (!answer.meetings.some((one) => one.id === id)) meetings.delete(id);
    }
    unsure = [];
    update({
      meetings,
      older: answer.next ?? undefined,
      current: true,
      limits: answer.limits,
      proposers: answer.proposers,
    });
    return undefined;
  }

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,

    load,

    /** One more page of ended meetings. */
    async loadOlder(): Promise<MeetingFailure | undefined> {
      const before = connection;
      const answer = await loadMeetings(state.older);
      if (before !== connection) return undefined;
      if (typeof answer === 'string') return answer;
      update({
        meetings: merge(answer.meetings),
        older: answer.next ?? undefined,
      });
      return undefined;
    },

    /** From a live event, or from the answer to a change. */
    apply: (meeting: Meeting) => {
      update({ meetings: merge([meeting]) });
    },

    /** Deleted for good, here or in another window. */
    remove: (ids: readonly string[]) => {
      if (ids.length === 0) return;
      const meetings = new Map(state.meetings);
      for (const id of ids) meetings.delete(id);
      update({ meetings });
      // Older ones would begin after one that is gone.
      if (state.older !== undefined && ids.includes(state.older)) void load();
    },

    /** What was shown stays, but may be out of date. */
    disconnect: () => {
      connection++;
      unsure = [...(state.meetings?.keys() ?? [])];
      update({ current: false });
    },

    show: (dialog?: OpenDialog) => {
      update({ view: { dialog } });
    },

    /** For signing out. */
    reset: () => {
      connection++;
      unsure = [];
      update({
        ...NEW,
        meetings: undefined,
        older: undefined,
        limits: undefined,
      });
    },
  };
}

export const meetingStore = createMeetingStore();

/** Opens the meetings from another page. */
export function openMeetings(dialog?: OpenDialog) {
  meetingStore.show(dialog);
  window.location.hash = hrefOf('meetings');
}

/** The newest first. */
export const inOrder = (
  meetings: ReadonlyMap<string, Meeting> | undefined,
): readonly Meeting[] =>
  [...(meetings?.values() ?? [])].toSorted(
    (one, other) => other.createdAt - one.createdAt,
  );

export function useMeetingState(): MeetingStoreState {
  return useSyncExternalStore(
    meetingStore.subscribe,
    meetingStore.getState,
    meetingStore.getState,
  );
}
