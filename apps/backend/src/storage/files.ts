import {
  closeSync,
  constants,
  fchmodSync,
  fsyncSync,
  linkSync,
  openSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname } from 'node:path';

/** Nobody else may read it, not even while it is being written. */
export function preparePrivateFile(path: string): void {
  // Never through a link, which could lead to any other file.
  const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = constants;
  const file = openSync(
    path,
    O_WRONLY | O_APPEND | O_CREAT | O_NOFOLLOW,
    0o600,
  );
  try {
    fchmodSync(file, 0o600);
  } finally {
    closeSync(file);
  }
}

/** So that a new name in a folder survives a power failure. */
export function saveFolder(path: string): void {
  const folder = openSync(dirname(path), 'r');
  try {
    fsyncSync(folder);
  } finally {
    closeSync(folder);
  }
}

/**
 * Writes a private file completely or not at all, also if the power fails.
 * Returns false if it may not be replaced and exists.
 */
export function writePrivateFile(
  path: string,
  content: Buffer | string,
  { replace }: { replace: boolean },
): boolean {
  const unfinished = `${path}.${String(process.pid)}.tmp`;
  rmSync(unfinished, { force: true });
  const file = openSync(unfinished, 'wx', 0o600);
  try {
    writeFileSync(file, content);
    fsyncSync(file);
  } finally {
    closeSync(file);
  }
  try {
    if (replace) renameSync(unfinished, path);
    else linkSync(unfinished, path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  } finally {
    rmSync(unfinished, { force: true });
  }
  saveFolder(path);
  return true;
}
