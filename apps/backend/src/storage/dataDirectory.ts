import { chmodSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isFreeOrFolder, isInside } from './paths.ts';
import { finishRestore } from './restoreJournal.ts';

export const SOURCE_TREE = fileURLToPath(
  new URL('../../../../', import.meta.url),
);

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
  // A link would bring everything private to another place.
  if (!isFreeOrFolder(folder)) {
    throw new Error(`"${name}" in the private folder must be a real folder`);
  }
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
