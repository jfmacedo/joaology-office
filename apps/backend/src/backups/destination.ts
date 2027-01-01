import { constants, existsSync, realpathSync } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { SOURCE_TREE } from '../storage/dataDirectory.ts';
import { isInside } from '../storage/paths.ts';

export type DestinationProblem =
  'folder_missing' | 'folder_protected' | 'folder_refused' | 'folder_synced';

export interface Destination {
  path: string;
  /**
   * It is not on the disk of the office. If it later seems to be, the disk was
   * taken away and only an empty folder with its name is left.
   */
  otherDisk: boolean;
}

/** Inside the chosen folder, so that nothing else there is ever touched. */
export const DESTINATION_FOLDER = 'Joaology Office Backups';

/** Folders of a home that online services upload by themselves. */
const SYNCED = [
  /^Library\/(Mobile Documents|CloudStorage)(\/|$)/i,
  /^(Dropbox|OneDrive|Google Drive|GoogleDrive|iCloud Drive|Box|MEGA|pCloud Drive)\b/i,
];

const isSynced = (path: string, home: string) =>
  isInside(path, home) &&
  SYNCED.some((folder) =>
    folder.test(path.slice(realpathSync.native(home).length + 1)),
  );

/** Whether any folder above it, or itself, is a Git repository. */
function isInRepository(path: string): boolean {
  for (let folder = path; ; folder = dirname(folder)) {
    if (existsSync(join(folder, '.git'))) return true;
    if (dirname(folder) === folder) return false;
  }
}

/**
 * The real path of the folder that the CEO has chosen, or why backups can't
 * go there. It has to exist, because a missing one is a disk that isn't
 * connected.
 */
export async function checkDestination(
  chosen: string,
  base: string,
  home = homedir(),
): Promise<Destination | { problem: DestinationProblem }> {
  if (!isAbsolute(chosen) || chosen.includes('\0')) {
    return { problem: 'folder_missing' };
  }
  let path: string;
  try {
    if (!(await stat(chosen)).isDirectory()) {
      return { problem: 'folder_missing' };
    }
    path = realpathSync.native(chosen);
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    const isProtected = code === 'EACCES' || code === 'EPERM';
    return { problem: isProtected ? 'folder_protected' : 'folder_missing' };
  }
  if (
    isInside(path, base) ||
    isInside(path, SOURCE_TREE) ||
    isInRepository(path)
  ) {
    return { problem: 'folder_refused' };
  }
  if (isSynced(path, home)) return { problem: 'folder_synced' };
  try {
    await access(path, constants.R_OK | constants.W_OK | constants.X_OK);
  } catch {
    return { problem: 'folder_protected' };
  }
  const [there, here] = await Promise.all([stat(path), stat(base)]);
  return { path, otherDisk: there.dev !== here.dev };
}
