import type { Figures } from '@office/shared';
import { useSyncExternalStore } from 'react';
import { loadFigures } from '../services/figures.ts';
import { nextMidnight, startOf, type Period } from './periods.ts';

export interface FigureStoreState {
  /** By period. Something is missing until the backend has answered. */
  figures: Partial<Record<Period, Figures>>;
  /** False while they may have changed without being reported. */
  current: boolean;
  /** For the dashboard and the performance of an employee. */
  period: Period;
}

const NEW: FigureStoreState = { figures: {}, current: false, period: 'today' };

/**
 * The figures as the backend counts them. The page adds nothing of its own,
 * and nothing is saved in the browser.
 */
export function createFigureStore() {
  let state = NEW;
  /** Changes when the connection is lost or the CEO signs out. */
  let connection = 0;
  let loading = false;
  let again = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const update = (change: Partial<FigureStoreState>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  async function loadOnce(): Promise<void> {
    const before = connection;
    const now = Date.now();
    // The indicators always show today, and everything completed so far.
    const periods = [...new Set<Period>(['today', 'all', state.period])];
    const answers = await Promise.all(
      periods.map((period) => loadFigures(startOf(period, now))),
    );
    if (before !== connection) return;
    if (answers.includes(undefined)) {
      update({ current: false });
      return;
    }
    update({
      figures: Object.fromEntries(
        periods.map((period, index) => [period, answers[index]]),
      ),
      current: true,
    });
    // Then today is another day.
    clearTimeout(timer);
    timer = setTimeout(() => void load(), nextMidnight(now) - now + 1000);
  }

  /** One at a time. What changes meanwhile is asked for once more. */
  async function load(): Promise<void> {
    again = true;
    if (loading) return;
    loading = true;
    while (again) {
      again = false;
      await loadOnce();
    }
    loading = false;
  }

  const disconnect = () => {
    connection++;
    clearTimeout(timer);
    update({ current: false });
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

    choose: (period: Period) => {
      update({ period });
      void load();
    },

    /** What was shown stays, but may be out of date. */
    disconnect,

    /** For signing out. */
    reset: () => {
      disconnect();
      update(NEW);
    },
  };
}

export const figureStore = createFigureStore();

export function useFigureState(): FigureStoreState {
  return useSyncExternalStore(
    figureStore.subscribe,
    figureStore.getState,
    figureStore.getState,
  );
}

/** Undefined while it isn't known what is true now. */
export function useCurrentFigures(period: Period): Figures | undefined {
  const { figures, current } = useFigureState();
  return current ? figures[period] : undefined;
}
