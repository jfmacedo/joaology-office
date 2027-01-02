import type { MemoryList } from '@office/shared';
import { useSyncExternalStore } from 'react';
import { openFiles } from '../files/fileStore.ts';
import { loadMemories, type MemoryFailure } from '../services/memories.ts';

type OpenDialog =
  | { kind: 'new'; agentId?: string | undefined }
  | { kind: 'memory' | 'suggestion'; id: string };

interface MemoriesView {
  /** Only what this employee may use, or all. */
  agentId: string;
  dialog?: OpenDialog | undefined;
}

export interface MemoryStoreState {
  /** Missing until the backend has answered. */
  list?: MemoryList | undefined;
  /** False while memories may have changed without being reported. */
  current: boolean;
  view: MemoriesView;
}

const NEW: MemoryStoreState = { current: false, view: { agentId: '' } };

/** What the employees remember. Nothing is saved in the browser. */
export function createMemoryStore() {
  let state = NEW;
  /** Only the answer to the latest question counts. */
  let question = 0;
  const listeners = new Set<() => void>();

  const update = (change: Partial<MemoryStoreState>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,

    /** After connecting, and whenever something has changed. */
    async load(): Promise<MemoryFailure | undefined> {
      const own = ++question;
      const answer = await loadMemories();
      if (own !== question) return undefined;
      if (typeof answer === 'string') {
        update({ current: false });
        return answer;
      }
      update({ list: answer, current: true });
      return undefined;
    },

    /** What was shown stays, but may be out of date. */
    disconnect: () => {
      question++;
      update({ current: false });
    },

    show: (view: Partial<MemoriesView>) => {
      update({ view: { ...state.view, ...view } });
    },

    /** For signing out. */
    reset: () => {
      question++;
      update({ ...NEW, list: undefined });
    },
  };
}

export const memoryStore = createMemoryStore();

/** Opens the memories, which are a part of the Files page. */
export function openMemories(view: Partial<MemoriesView> = {}) {
  memoryStore.show({ agentId: '', dialog: undefined, ...view });
  openFiles({ part: 'memories' });
}

export function useMemoryState(): MemoryStoreState {
  return useSyncExternalStore(
    memoryStore.subscribe,
    memoryStore.getState,
    memoryStore.getState,
  );
}
