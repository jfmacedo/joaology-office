import type { BackupOverview } from '@office/shared';
import { useSyncExternalStore } from 'react';
import { loadBackups } from '../services/backups.ts';

interface BackupStoreState {
  /** Missing until the backend has answered. */
  overview?: BackupOverview | undefined;
  /** False while something may have changed without being reported. */
  current: boolean;
}

/** What is known about the backups. Nothing is saved in the browser. */
export function createBackupStore() {
  let state: BackupStoreState = { current: false };
  /** Only the answer to the latest question counts. */
  let question = 0;
  const listeners = new Set<() => void>();
  const update = (next: BackupStoreState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  const load = async () => {
    const own = ++question;
    const answer = await loadBackups();
    if (own !== question) return;
    if (typeof answer === 'string') update({ ...state, current: false });
    else update({ overview: answer, current: true });
  };

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,
    load,
    /** Only while somebody looks at them, because it reads the disks. */
    refresh: () => {
      if (listeners.size > 0) void load();
    },
    disconnect: () => {
      question++;
      if (state.current) update({ ...state, current: false });
    },
    /** For signing out. */
    reset: () => {
      question++;
      update({ current: false });
    },
  };
}

export const backupStore = createBackupStore();

export function useBackupState(): BackupStoreState {
  return useSyncExternalStore(
    backupStore.subscribe,
    backupStore.getState,
    backupStore.getState,
  );
}
