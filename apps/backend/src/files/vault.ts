import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { join } from 'node:path';
import type { Cipher } from '../storage/cipher.ts';
import { writePrivateFile } from '../storage/files.ts';
import { isId } from '../tasks/input.ts';

const ENDING = '.encrypted';
/** Encrypted content is this much longer than the content itself. */
const OVERHEAD = 29;

/** A link would lead out of the folder, and a pipe would block. */
const READ_ONLY =
  constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

/** The stored content is missing or isn't what was stored. */
export class DamagedFileError extends Error {
  constructor() {
    super('The stored content is missing or was changed');
  }
}

/**
 * One private folder with the encrypted contents of files. Each has a random
 * ID as its name. What the CEO calls a file is never a part of a real path, so
 * no name can lead out of here.
 */
export function createVault(folder: string, cipher: Cipher) {
  const opened = lstatSync(folder);

  /** Refuses to work if somebody has put another folder in its place. */
  function placeOf(id: string): string {
    if (!isId(id)) throw new Error('Not the ID of a file');
    const now = lstatSync(folder);
    if (
      !now.isDirectory() ||
      now.ino !== opened.ino ||
      now.dev !== opened.dev
    ) {
      throw new Error('The folder of the files was replaced');
    }
    return join(folder, id + ENDING);
  }

  return {
    /** Completely or not at all, and never over another one. */
    write(id: string, content: Buffer): void {
      const sealed = cipher.sealFile(id, content);
      if (!writePrivateFile(placeOf(id), sealed, { replace: false })) {
        throw new Error('This file is already stored');
      }
    },

    read(id: string, size: number): Buffer {
      const path = placeOf(id);
      try {
        const file = openSync(path, READ_ONLY);
        try {
          const stats = fstatSync(file);
          if (
            !stats.isFile() ||
            stats.nlink !== 1 ||
            stats.size !== size + OVERHEAD
          ) {
            throw new DamagedFileError();
          }
          return cipher.openFile(id, readFileSync(file));
        } finally {
          closeSync(file);
        }
      } catch {
        throw new DamagedFileError();
      }
    },

    /** Also what an interrupted write has left. A link itself is removed. */
    remove(id: string): void {
      placeOf(id);
      for (const name of readdirSync(folder)) {
        if (name.startsWith(id + ENDING)) rmSync(join(folder, name));
      }
    },

    /** Every ID that has a content here. */
    ids: (): string[] =>
      readdirSync(folder)
        .filter((name) => name.endsWith(ENDING))
        .map((name) => name.slice(0, -ENDING.length))
        .filter(isId),
  };
}

export type Vault = ReturnType<typeof createVault>;
