import type { CopiesPreview, CopiesRequest } from '@office/shared';
import { createHash } from 'node:crypto';
import type { Recorder } from '../audit/recorder.ts';
import type { Cipher } from '../storage/cipher.ts';
import { removeCopy, sortCopies } from '../storage/copies.ts';

/**
 * Deletes old copies from before upgrades. Only the CEO does that, never a
 * timer, and the newest ones that can be opened always stay.
 */
export function createUpgradeCopies({
  folder,
  cipher,
  audit,
}: {
  /** The folder of the database. */
  folder: string;
  cipher: Cipher;
  audit: Recorder;
}) {
  function preview(): CopiesPreview {
    const sorted = sortCopies(folder, cipher);
    return {
      ...sorted,
      digest: createHash('sha256')
        .update(JSON.stringify([sorted.old, sorted.kept]))
        .digest('hex'),
    };
  }

  return {
    preview,
    delete({
      digest,
    }: Pick<CopiesRequest, 'digest'>): 'outdated' | 'not_found' | undefined {
      const { old, digest: present } = preview();
      if (present !== digest) return 'outdated';
      if (old.length === 0) return 'not_found';
      let count = 0;
      try {
        for (const { name } of old) {
          removeCopy(folder, name);
          count++;
        }
      } finally {
        // Also if the disk has stopped in between: what is gone is gone.
        if (count > 0) audit.record({ type: 'copies-deleted', count });
      }
      return undefined;
    },
  };
}

export type UpgradeCopies = ReturnType<typeof createUpgradeCopies>;
