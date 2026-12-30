import { randomUUID } from 'node:crypto';
import type { Control } from '@office/shared';
import type { Ai } from '../ai/ai.ts';
import type { PauseStore } from './pauseFile.ts';

interface ControlOptions {
  ai: Pick<Ai, 'pause' | 'resume'>;
  store: PauseStore;
  onChange: (control: Control) => void;
}

/** The emergency pause. Only the CEO uses it, and no agent can reach it. */
export function createControl({ ai, store, onChange }: ControlOptions) {
  let control: Control = store.load() ?? { paused: false };
  if (control.paused) ai.pause();

  return {
    state: () => control,

    /** Stops first and saves afterwards, so a full disk can't delay it. */
    pause() {
      if (!control.paused) {
        control = { paused: true, id: randomUUID(), since: Date.now() };
        ai.pause();
        onChange(control);
      }
      // Also when pressed again, in case it could not be saved before.
      store.save(control);
    },

    /**
     * Ends exactly the pause that the CEO has seen, and not a newer one.
     * Nothing that was stopped starts again.
     */
    resume(id: string): boolean {
      if (!control.paused || control.id !== id) return false;
      // An error here keeps the office paused.
      store.clear();
      control = { paused: false };
      ai.resume();
      onChange(control);
      return true;
    },
  };
}

export type OfficeControl = ReturnType<typeof createControl>;
