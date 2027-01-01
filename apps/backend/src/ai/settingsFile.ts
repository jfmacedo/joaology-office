import {
  closeSync,
  fsyncSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { parseSettings, type AiSettings } from './settings.ts';

/** Where the choice of models is kept, as text. */
export interface SettingsStore {
  /** Undefined if there is none yet, so the default settings count. */
  read: () => string | undefined;
  write: (text: string) => void;
}

/**
 * The file in the private data folder, which backups include. It is replaced as
 * a whole, so a stop at any moment leaves either the earlier or the new one.
 */
export function createSettingsFile(path: string): SettingsStore {
  return {
    read() {
      try {
        return readFileSync(path, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
          return undefined;
        throw error;
      }
    },
    write(text) {
      const unfinished = `${path}.${randomUUID()}.tmp`;
      try {
        const file = openSync(unfinished, 'wx', 0o600);
        try {
          writeFileSync(file, text);
          fsyncSync(file);
        } finally {
          closeSync(file);
        }
        renameSync(unfinished, path);
      } finally {
        rmSync(unfinished, { force: true });
      }
    },
  };
}

/** For tests. */
export function createSettingsMemory(text?: string): SettingsStore {
  let kept = text;
  return {
    read: () => kept,
    write(next) {
      kept = next;
    },
  };
}

export const loadSettings = (path: string): AiSettings =>
  parseSettings(createSettingsFile(path).read());
