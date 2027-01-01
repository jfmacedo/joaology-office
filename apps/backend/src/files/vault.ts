import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Cipher } from '../storage/cipher.ts';
import { writePrivateFile } from '../storage/files.ts';
import { pinFolder, readPlainFile } from '../storage/paths.ts';
import { isId } from '../tasks/input.ts';

const ENDING = '.encrypted';
/** Encrypted content is this much longer than the content itself. */
const OVERHEAD = 29;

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
  /** Refuses to work if somebody has put another folder in its place. */
  const checkFolder = pinFolder(folder);

  function placeOf(id: string): string {
    if (!isId(id)) throw new Error('Not the ID of a file');
    checkFolder();
    return join(folder, id + ENDING);
  }

  const names = () => {
    checkFolder();
    return readdirSync(folder);
  };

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
        const sealed = readPlainFile(path, size + OVERHEAD);
        if (!sealed) throw new DamagedFileError();
        return cipher.openFile(id, sealed);
      } catch {
        throw new DamagedFileError();
      }
    },

    /** Also what an interrupted write has left. A link itself is removed. */
    remove(id: string): void {
      placeOf(id);
      for (const name of names()) {
        if (name.startsWith(id + ENDING)) rmSync(join(folder, name));
      }
    },

    /** Every ID that has a content here. */
    ids: (): string[] =>
      names()
        .filter((name) => name.endsWith(ENDING))
        .map((name) => name.slice(0, -ENDING.length))
        .filter(isId),
  };
}

export type Vault = ReturnType<typeof createVault>;
