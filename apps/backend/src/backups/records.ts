import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFAULT_BACKUP_SETTINGS,
  isBackupEvent,
  isBackupSettings,
  LONGEST_DESTINATION,
  type BackupEvent,
  type BackupSettings,
} from '@office/shared';
import { writePrivateFile } from '../storage/files.ts';
import type { Destination } from './destination.ts';

const MOST_EVENTS = 200;

/**
 * Settings and history are files beside the database, because a restore must
 * not take back what happened since then. They hold no private text.
 */
export function createRecords(base: string, now: () => number) {
  const read = (name: string): unknown => {
    try {
      return JSON.parse(readFileSync(join(base, name), 'utf8'));
    } catch {
      return undefined;
    }
  };
  const write = (name: string, value: unknown) => {
    writePrivateFile(join(base, name), `${JSON.stringify(value, null, 2)}\n`, {
      replace: true,
    });
  };
  const history = (): BackupEvent[] => {
    const value = read('backup-history.json');
    return Array.isArray(value) ? value.filter(isBackupEvent) : [];
  };

  return {
    /** A damaged file means the usual settings, and never no backups. */
    settings(): BackupSettings {
      const value = read('backup-settings.json');
      if (!isBackupSettings(value)) return DEFAULT_BACKUP_SETTINGS;
      const { automatic, frequency, keepDaily, keepWeekly } = value;
      return { automatic, frequency, keepDaily, keepWeekly };
    },
    saveSettings: (settings: BackupSettings) => {
      write('backup-settings.json', settings);
    },

    destination(): Destination | null {
      const value = read('backup-destination.json');
      if (typeof value !== 'object' || value === null) return null;
      const { path, otherDisk } = value as Partial<Record<string, unknown>>;
      return typeof path === 'string' && path.length <= LONGEST_DESTINATION
        ? { path, otherDisk: otherDisk === true }
        : null;
    },
    saveDestination: (destination: Destination | null) => {
      write('backup-destination.json', destination);
    },

    /** Removes half-written records of a backend that was stopped. */
    removeUnfinished() {
      for (const name of readdirSync(base)) {
        if (/^(backup-[a-z]+|restore|retention)\.json\.\d+\.tmp$/.test(name)) {
          rmSync(join(base, name), { force: true });
        }
      }
    },

    /** Newest first. */
    history: () => history().toReversed(),
    add(event: Omit<BackupEvent, 'id' | 'at'>) {
      const added = { id: randomUUID(), at: now(), ...event };
      write('backup-history.json', [...history(), added].slice(-MOST_EVENTS));
    },
  };
}

export type Records = ReturnType<typeof createRecords>;
