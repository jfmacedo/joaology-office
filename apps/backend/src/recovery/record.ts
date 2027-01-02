import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createAudit } from '../audit/audit.ts';
import type { AuditEvent } from '../audit/events.ts';
import { openDatabase, type Storage } from '../storage/database.ts';
import type { KeyStore } from '../storage/keychain.ts';

const PROBLEM = 'This could not be written to the audit log.';

/** For a command in the terminal. What it has done counts in any case. */
export function recordCommand(storage: Storage, event: AuditEvent): void {
  try {
    createAudit({ storage }).append(event);
  } catch {
    console.error(PROBLEM);
  }
}

/** The same for a command that doesn't have the database open. */
export function recordCommandIn(
  folder: string,
  store: KeyStore,
  event: AuditEvent,
): void {
  // Opening would make a new one.
  if (!existsSync(join(folder, 'office.db'))) return;
  let storage: Storage;
  try {
    storage = openDatabase(folder, store);
  } catch {
    console.error(PROBLEM);
    return;
  }
  recordCommand(storage, event);
  storage.database.close();
}
