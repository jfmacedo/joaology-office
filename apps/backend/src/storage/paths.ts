// The rules for every folder in which the office reads and writes by itself.
import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  realpathSync,
  type Stats,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';

/** A link would lead out of a folder, and a pipe would block. */
export const READ_ONLY =
  constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

const look = (path: string) => lstatSync(path, { throwIfNoEntry: false });

/** The real location, also if the last folders do not exist yet. */
function realLocation(path: string): string {
  if (existsSync(path)) return realpathSync.native(path);
  // Nobody can say where a link to nothing will lead later.
  if (look(path)) throw new Error('A link leads to nothing');
  return join(realLocation(dirname(path)), basename(path));
}

export function isInside(path: string, folder: string): boolean {
  const way = relative(realLocation(folder), realLocation(path));
  return way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

/** Whether it is a folder itself, and not a link to one. */
export const isRealFolder = (path: string): boolean =>
  look(path)?.isDirectory() === true;

/** Whether nothing is there yet, or a folder that is no link. */
export const isFreeOrFolder = (path: string): boolean =>
  look(path)?.isDirectory() !== false;

const isSame = (one: Stats, other: Stats) =>
  one.ino === other.ino && one.dev === other.dev;

/**
 * Remembers a folder. What it returns fails if somebody has since put another
 * folder or a link in its place. Node.js can't open a file relative to an open
 * folder, so a very short moment between this check and the use remains.
 */
export function pinFolder(folder: string): () => void {
  const pinned = lstatSync(folder);
  if (!pinned.isDirectory()) throw new Error('Not a folder');
  return () => {
    const now = look(folder);
    if (!now?.isDirectory() || !isSame(now, pinned)) {
      throw new Error('The folder was replaced');
    }
  };
}

/** A file with only this one name, and no link. Undefined otherwise. */
export function plainFile(path: string): Stats | undefined {
  const stats = look(path);
  return stats?.isFile() && stats.nlink === 1 ? stats : undefined;
}

/** Undefined if it isn't such a file, or not exactly this long. */
export function readPlainFile(path: string, size: number): Buffer | undefined {
  const file = openSync(path, READ_ONLY);
  try {
    const stats = fstatSync(file);
    return stats.isFile() && stats.nlink === 1 && stats.size === size
      ? readFileSync(file)
      : undefined;
  } finally {
    closeSync(file);
  }
}

/** Whether it is still the same file, unchanged since then. */
export function isUnchanged(path: string, before: Stats): boolean {
  const now = plainFile(path);
  return (
    now !== undefined &&
    isSame(now, before) &&
    now.size === before.size &&
    now.mtimeMs === before.mtimeMs
  );
}
