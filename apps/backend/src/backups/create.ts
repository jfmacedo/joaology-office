import { randomUUID } from 'node:crypto';
import {
  chmodSync,
  constants,
  copyFileSync,
  existsSync,
  readFileSync,
} from 'node:fs';
import { open, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { BackupContents, BackupKind } from '@office/shared';
import type { Storage } from '../storage/database.ts';
import { preparePrivateFile } from '../storage/files.ts';
import { readKeyFile } from '../storage/keys.ts';
import { isUnchanged, pinFolder, plainFile } from '../storage/paths.ts';
import {
  BackupError,
  buildBackup,
  CONFIG_PART,
  DATABASE_PART,
  filePart,
  nameOf,
  partPlace,
  sha256,
  writeManifest,
  writePart,
  type Manifest,
  type Part,
} from './format.ts';

/**
 * Settings of the office that are files, and not in the database. Where the
 * external copies go is left out, because it belongs to this computer.
 */
export const CONFIG_FILES = ['ai-settings.json', 'backup-settings.json'];

const count = (database: DatabaseSync, table: string) =>
  Number(database.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n);

/** Checks the copy of the database, and says what it holds. */
export function inspect(path: string): {
  schema: number;
  contents: BackupContents;
} {
  const database = new DatabaseSync(path, { readOnly: true });
  try {
    const check = database.prepare('PRAGMA quick_check(1)').get();
    if (check?.quick_check !== 'ok') throw new BackupError('failed');
    const version = database.prepare('PRAGMA user_version').get();
    return {
      schema: Number(version?.user_version),
      contents: {
        employees: count(database, 'agents'),
        tasks: count(database, 'tasks'),
        memories: count(database, 'memories'),
        files: count(database, `files WHERE state = 'stored'`),
        conversations: count(database, 'conversations'),
      },
    };
  } finally {
    database.close();
  }
}

export interface CreateOptions {
  /** The private folder of the office. */
  base: string;
  storage: Storage;
  /** Where the new backup goes. */
  root: string;
  kind: BackupKind;
  now: number;
}

/**
 * Makes a complete backup of everything the office stores. The database holds
 * all tables, so what is added there later, such as conversations, custom
 * employees and layouts, is included without a change here.
 */
export async function createBackup({
  base,
  storage: { database, cipher },
  root,
  kind,
  now,
}: CreateOptions): Promise<{ name: string; manifest: Manifest }> {
  const id = randomUUID();
  const name = nameOf(now, id);
  const manifest = await buildBackup(root, name, cipher, async (work) => {
    const copy = join(work, 'office.db.tmp');
    const missing = new Set<string>();

    // Without a pause in between, so that all of it is from one moment.
    const keys = readKeyFile(join(base, 'database'));
    if (keys?.id !== cipher.keyId) throw new BackupError('other_key');
    preparePrivateFile(copy);
    database.prepare('VACUUM INTO ?').run(copy);
    const files = database
      .prepare(`SELECT id, size FROM files WHERE state = 'stored'`)
      .all()
      .map((row) => ({ id: String(row.id), size: Number(row.size) }));
    const checkFolder =
      files.length > 0 ? pinFolder(join(base, 'files')) : undefined;
    for (const file of files) {
      const from = join(base, 'files', `${file.id}.encrypted`);
      const to = join(work, filePart(file.id));
      checkFolder?.();
      const stats = plainFile(from);
      if (!stats) {
        missing.add(file.id);
        continue;
      }
      // On the same disk this only marks the content as used twice.
      copyFileSync(
        from,
        to,
        constants.COPYFILE_FICLONE | constants.COPYFILE_EXCL,
      );
      chmodSync(to, 0o600);
      // Copying follows links, so nobody may have put one there meanwhile.
      if (!isUnchanged(from, stats)) throw new BackupError('failed');
    }
    const config = Object.fromEntries(
      CONFIG_FILES.map((file) => {
        const path = join(base, file);
        return [file, existsSync(path) ? readFileSync(path, 'utf8') : null];
      }),
    );

    const parts: Part[] = [];
    const seal = async (part: string, content: Buffer) => {
      const sealed = cipher.sealBackup(partPlace(id, part), content);
      await writePart(join(work, part), sealed);
      parts.push({ name: part, size: sealed.length, sha256: sha256(sealed) });
    };
    let inspected: ReturnType<typeof inspect>;
    try {
      inspected = inspect(copy);
      await seal(DATABASE_PART, await readFile(copy));
    } finally {
      for (const end of ['', '-wal', '-shm', '-journal']) {
        await rm(copy + end, { force: true });
      }
    }
    await seal(CONFIG_PART, Buffer.from(JSON.stringify(config)));

    // One damaged file must not prevent the backup of everything else.
    const damagedFiles = [...missing];
    for (const file of files) {
      if (missing.has(file.id)) continue;
      const path = join(work, filePart(file.id));
      const handle = await open(path, 'r');
      let sealed: Buffer;
      try {
        sealed = await handle.readFile();
        await handle.sync();
      } finally {
        await handle.close();
      }
      parts.push({
        name: filePart(file.id),
        size: sealed.length,
        sha256: sha256(sealed),
      });
      if (!opens(() => cipher.openFile(file.id, sealed).length === file.size)) {
        damagedFiles.push(file.id);
      }
    }
    await writeManifest(
      work,
      { id, createdAt: now, kind, ...inspected, parts, damagedFiles },
      keys,
      cipher,
    );
  });
  return { name, manifest };
}

function opens(check: () => boolean): boolean {
  try {
    return check();
  } catch {
    return false;
  }
}
