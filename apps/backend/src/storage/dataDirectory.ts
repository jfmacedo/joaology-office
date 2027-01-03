import { chmodSync, existsSync, mkdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { finishRestore } from './restoreJournal.ts';

export const SOURCE_TREE = fileURLToPath(
  new URL('../../../../', import.meta.url),
);

/** The real location, also if the last folders do not exist yet. */
function realLocation(path: string): string {
  if (existsSync(path)) return realpathSync.native(path);
  return join(realLocation(dirname(path)), basename(path));
}

export function isInside(path: string, folder: string): boolean {
  const way = relative(realLocation(folder), realLocation(path));
  return way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

/** Refuses a place inside the source tree, where it could be published. */
function privatePath(name: string, configured: string | undefined): string {
  const base =
    configured ||
    join(homedir(), 'Library', 'Application Support', 'joaology-office');
  if (!isAbsolute(base)) {
    throw new Error('OFFICE_DATA_DIR must be an absolute path');
  }
  const path = join(base, name);
  if (isInside(path, SOURCE_TREE)) {
    throw new Error('OFFICE_DATA_DIR must be outside the source tree');
  }
  return path;
}

/** The private folder that holds everything of the office. */
export const officeFolder = (configured = process.env.OFFICE_DATA_DIR) =>
  dirname(privatePath('database', configured));

/** Where the owner can choose the AI models. The file is optional. */
export function aiSettingsFile(
  configured = process.env.OFFICE_DATA_DIR,
): string {
  return privatePath('ai-settings.json', configured);
}

/** Exists while the CEO has paused the office. */
export function pauseFile(configured = process.env.OFFICE_DATA_DIR): string {
  return privatePath('paused.json', configured);
}

/** A folder that only the owner's account can open. */
function openPrivateFolder(name: string, configured: string | undefined) {
  const folder = privatePath(name, configured);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  // Also if the folder existed before, with wider access.
  chmodSync(folder, 0o700);
  return folder;
}

/** Also finishes a restore that was interrupted, before anything is opened. */
export function openDatabaseFolder(configured = process.env.OFFICE_DATA_DIR) {
  finishRestore(officeFolder(configured));
  return openPrivateFolder('database', configured);
}

/** For the encrypted contents of the CEO's files. */
export const openFilesFolder = (configured = process.env.OFFICE_DATA_DIR) =>
  openPrivateFolder('files', configured);
