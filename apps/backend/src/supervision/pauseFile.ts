import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isControl, type Control } from '@office/shared';

export type Pause = Extract<Control, { paused: true }>;

/** Remembers a pause, so that a restart never ends it. */
export interface PauseStore {
  load: () => Pause | undefined;
  save: (pause: Pause) => void;
  clear: () => void;
}

/**
 * A small file in the private data folder. It works without the database,
 * and without a change to it. If it exists the office is paused, also when it
 * can't be read.
 */
export function createPauseFile(path: string): PauseStore {
  return {
    load() {
      try {
        const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
        if (isControl(value) && value.paused) return value;
      } catch (error) {
        const { code } = error as NodeJS.ErrnoException;
        if (code === 'ENOENT') return undefined;
      }
      return { paused: true, id: 'unreadable', since: Date.now() };
    },
    save(pause) {
      writeFileSync(path, JSON.stringify(pause), { mode: 0o600 });
    },
    clear() {
      rmSync(path, { force: true });
    },
  };
}

/** For tests. */
export function createPauseMemory(kept?: Pause): PauseStore {
  let pause = kept;
  return {
    load: () => pause,
    save(next) {
      pause = next;
    },
    clear() {
      pause = undefined;
    },
  };
}
