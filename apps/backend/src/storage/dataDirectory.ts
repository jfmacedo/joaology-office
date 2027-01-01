import { chmodSync, existsSync, mkdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_TREE = fileURLToPath(new URL('../../../../', import.meta.url));

/** The real location, also if the last folders do not exist yet. */
function realLocation(path: string): string {
  if (existsSync(path)) return realpathSync.native(path);
  return join(realLocation(dirname(path)), basename(path));
}

function isInside(path: string, folder: string): boolean {
  const way = relative(realLocation(folder), realLocation(path));
  return way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

/**
 * The private folder for the database, readable only by the owner's account.
 * Refuses a place inside the source tree, where it could be published.
 */
export function openDatabaseFolder(
  configured = process.env.OFFICE_DATA_DIR,
): string {
  const base =
    configured ||
    join(homedir(), 'Library', 'Application Support', 'joaology-office');
  if (!isAbsolute(base)) {
    throw new Error('OFFICE_DATA_DIR must be an absolute path');
  }
  const folder = join(base, 'database');
  if (isInside(folder, SOURCE_TREE)) {
    throw new Error('OFFICE_DATA_DIR must be outside the source tree');
  }
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  // Also if the folder existed before, with wider access.
  chmodSync(folder, 0o700);
  return folder;
}
