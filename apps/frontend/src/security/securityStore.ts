import type { SecurityOverview } from '@office/shared';
import { useSyncExternalStore } from 'react';
import { loadSecurity, type SecurityFailure } from '../services/security.ts';

export const SECURITY_VIEWS = [
  'overview',
  'approvals',
  'log',
  'alerts',
  'privacy',
] as const;
export type SecurityView = (typeof SECURITY_VIEWS)[number];

export interface SecurityStoreState {
  /** Missing until the backend has answered. */
  overview?: SecurityOverview;
  /** False while something may have changed without being reported. */
  current: boolean;
  /** Why the latest question had no answer. */
  failure?: SecurityFailure;
  /** Grows with every reason to load the lists again. */
  revision: number;
  view: SecurityView;
}

const NEW: SecurityStoreState = {
  current: false,
  revision: 0,
  view: 'overview',
};

/** What the backend says about the security. Nothing is saved in the browser. */
export function createSecurityStore() {
  let state = NEW;
  /** Changes when the connection is lost or the CEO signs out. */
  let connection = 0;
  let loading = false;
  let again = false;
  const listeners = new Set<() => void>();
  const update = (next: SecurityStoreState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  async function loadOnce(): Promise<void> {
    const before = connection;
    const answer = await loadSecurity();
    if (before !== connection) return;
    if (typeof answer === 'string') {
      update({ ...state, current: false, failure: answer });
      return;
    }
    const { revision, view } = state;
    update({ overview: answer, current: true, revision, view });
  }

  /** One at a time. What changes meanwhile is asked for once more. */
  async function load(): Promise<void> {
    again = true;
    update({ ...state, revision: state.revision + 1 });
    if (loading) return;
    loading = true;
    while (again) {
      again = false;
      await loadOnce();
    }
    loading = false;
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
    /** Only while somebody looks at it, because it reads everything. */
    refresh: () => {
      if (listeners.size > 0) void load();
    },
    show: (view: SecurityView) => {
      update({ ...state, view });
    },
    disconnect: () => {
      connection++;
      if (state.current) update({ ...state, current: false });
    },
    /** For signing out. */
    reset: () => {
      connection++;
      update(NEW);
    },
  };
}

export const securityStore = createSecurityStore();

export function useSecurityState(): SecurityStoreState {
  return useSyncExternalStore(
    securityStore.subscribe,
    securityStore.getState,
    securityStore.getState,
  );
}
