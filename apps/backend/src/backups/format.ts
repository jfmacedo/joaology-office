import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import {
  chmod,
  copyFile,
  mkdir,
  open,
  readdir,
  rename,
  rm,
} from 'node:fs/promises';
import { join } from 'node:path';
import {
  isBackupContents,
  isBackupKind,
  type BackupContents,
  type BackupKind,
  type BackupProblem,
} from '@office/shared';
import type { Cipher } from '../storage/cipher.ts';
import { parseKeyFile, type KeyFile } from '../storage/keys.ts';
import { MIGRATIONS } from '../storage/migrations.ts';
import { isFreeOrFolder, pinFolder, READ_ONLY } from '../storage/paths.ts';
import { isId } from '../tasks/input.ts';

/** Why it isn't possible. Never says what was inside. */
export class BackupError extends Error {
  readonly problem: BackupProblem;
  constructor(problem: BackupProblem, options?: ErrorOptions) {
    super(`Backup problem: ${problem}`, options);
    this.problem = problem;
  }
}

/** Says for every error what the CEO can do about it. */
export function problemOf(error: unknown): BackupProblem {
  if (error instanceof BackupError) return error.problem;
  switch ((error as NodeJS.ErrnoException | undefined)?.code) {
    case 'ENOSPC':
    case 'EDQUOT':
      return 'no_space';
    case 'EACCES':
    case 'EPERM':
    case 'EROFS':
      return 'no_access';
    case 'ENOENT':
    case 'ENXIO':
    case 'EIO':
      return 'unreachable';
    default:
      return 'failed';
  }
}

/** The parts of a backup, besides one for each file. */
export const DATABASE_PART = 'office.db.encrypted';
export const CONFIG_PART = 'settings.encrypted';
const FILE_PART = /^files\/([\w-]{36})\.encrypted$/;

export const filePart = (id: string) => `files/${id}.encrypted`;
export function fileOfPart(name: string): string | undefined {
  const id = FILE_PART.exec(name)?.[1];
  return id !== undefined && isId(id) ? id : undefined;
}

export interface Part {
  name: string;
  size: number;
  sha256: string;
}

interface Facts {
  id: string;
  createdAt: number;
  kind: BackupKind;
  /** Version of the database. */
  schema: number;
}

/** What is known without a key. All keys in it are encrypted themselves. */
export interface Header extends Facts {
  format: 1;
  keys: KeyFile;
  /** The facts again and the list of parts, encrypted. */
  sealed: string;
}

export interface Manifest extends Facts {
  parts: readonly Part[];
  contents: BackupContents;
  /** IDs of files that were damaged or missing when it was made. */
  damagedFiles: readonly string[];
}

const MANIFEST = 'manifest.json';
/** Enough for many thousands of files. */
const LONGEST_MANIFEST = 10_000_000;

/** Every folder with a backup. The time is that of this computer. */
const NAME = /^office-backup-\d{8}-\d{6}-[\da-f]{8}$/;
export const isBackupName = (name: string) => NAME.test(name);

export function nameOf(createdAt: number, id: string): string {
  const time = new Date(createdAt);
  const digits = [
    time.getFullYear(),
    time.getMonth() + 1,
    time.getDate(),
    time.getHours(),
    time.getMinutes(),
    time.getSeconds(),
  ].map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0'));
  return `office-backup-${digits.slice(0, 3).join('')}-${digits.slice(3).join('')}-${id.slice(0, 8)}`;
}

const UNFINISHED = '.unfinished-';

export const sha256 = (content: Buffer) =>
  createHash('sha256').update(content).digest('hex');

/** Never through a link, and never more than expected. */
export async function readPart(path: string, most: number): Promise<Buffer> {
  const file = await open(path, READ_ONLY);
  try {
    const stats = await file.stat();
    if (!stats.isFile() || stats.size > most) throw new BackupError('damaged');
    return await file.readFile();
  } finally {
    await file.close();
  }
}

/** Private, and really on the disk when it returns. */
export async function writePart(path: string, content: Buffer | string) {
  const file = await open(path, 'wx', 0o600);
  try {
    await file.writeFile(content);
    await file.sync();
  } finally {
    await file.close();
  }
}

/** On the same disk a copy shares its place with the original. */
export async function copyPart(from: string, to: string) {
  await copyFile(
    from,
    to,
    constants.COPYFILE_FICLONE | constants.COPYFILE_EXCL,
  );
  await chmod(to, 0o600);
  const file = await open(to, 'r');
  try {
    await file.sync();
  } finally {
    await file.close();
  }
}

/** Some external disks can't do this for folders. */
export async function syncFolder(path: string) {
  try {
    const folder = await open(path, 'r');
    try {
      await folder.sync();
    } finally {
      await folder.close();
    }
  } catch {
    // The files in it are saved already.
  }
}

const sealPlace = ({ id, createdAt, kind, schema }: Facts) => [
  'backup',
  id,
  String(createdAt),
  kind,
  String(schema),
];

export const partPlace = (id: string, name: string) => ['backup', id, name];

export async function writeManifest(
  folder: string,
  manifest: Manifest,
  keys: KeyFile,
  cipher: Cipher,
) {
  const { id, createdAt, kind, schema } = manifest;
  const header: Header = {
    format: 1,
    id,
    createdAt,
    kind,
    schema,
    keys,
    sealed: cipher
      .sealBackup(sealPlace(manifest), Buffer.from(JSON.stringify(manifest)))
      .toString('base64'),
  };
  await writePart(join(folder, MANIFEST), `${JSON.stringify(header)}\n`);
}

const isFacts = (value: Partial<Record<keyof Facts, unknown>>) =>
  isId(value.id) &&
  Number.isSafeInteger(value.createdAt) &&
  isBackupKind(value.kind) &&
  Number.isSafeInteger(value.schema);

/** What is known about a backup before it is opened. */
export async function readHeader(folder: string): Promise<Header> {
  const text = await readPart(join(folder, MANIFEST), LONGEST_MANIFEST);
  let value: unknown;
  try {
    value = JSON.parse(text.toString());
  } catch {
    throw new BackupError('damaged');
  }
  if (typeof value !== 'object' || value === null) {
    throw new BackupError('damaged');
  }
  const header = value as Partial<Record<keyof Header, unknown>>;
  if (typeof header.format === 'number' && header.format > 1) {
    throw new BackupError('too_new');
  }
  const keys = parseKeyFile(header.keys);
  if (
    header.format !== 1 ||
    !keys ||
    !isFacts(header) ||
    typeof header.sealed !== 'string'
  ) {
    throw new BackupError('damaged');
  }
  return { ...(header as unknown as Header), keys };
}

const isPart = (value: unknown): value is Part => {
  if (typeof value !== 'object' || value === null) return false;
  const { name, size, sha256: sum } = value as Partial<Record<string, unknown>>;
  return (
    typeof name === 'string' &&
    (name === DATABASE_PART ||
      name === CONFIG_PART ||
      fileOfPart(name) !== undefined) &&
    Number.isSafeInteger(size) &&
    typeof sum === 'string'
  );
};

/** Opens the list of parts. Any change to it, or to the header, is noticed. */
export function openManifest(header: Header, cipher: Cipher): Manifest {
  if (header.keys.id !== cipher.keyId) throw new BackupError('other_key');
  if (header.schema > MIGRATIONS.length) throw new BackupError('too_new');
  let value: Partial<Record<keyof Manifest, unknown>>;
  try {
    value = JSON.parse(
      cipher
        .openBackup(sealPlace(header), Buffer.from(header.sealed, 'base64'))
        .toString(),
    ) as typeof value;
  } catch {
    throw new BackupError('damaged');
  }
  const names = Array.isArray(value.parts)
    ? value.parts.filter(isPart).map(({ name }) => name)
    : [];
  if (
    !Array.isArray(value.parts) ||
    names.length !== value.parts.length ||
    new Set(names).size !== names.length ||
    !names.includes(DATABASE_PART) ||
    !names.includes(CONFIG_PART) ||
    !isBackupContents(value.contents) ||
    !Array.isArray(value.damagedFiles) ||
    !value.damagedFiles.every(isId)
  ) {
    throw new BackupError('damaged');
  }
  return value as Manifest;
}

/** Reads everything again and compares it with what was written. */
export async function verifyBackup(
  folder: string,
  cipher: Cipher,
): Promise<Manifest> {
  const manifest = openManifest(await readHeader(folder), cipher);
  for (const { name, size, sha256: expected } of manifest.parts) {
    let content: Buffer;
    try {
      content = await readPart(join(folder, name), size);
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      // A disk that was taken away is no damage.
      if (code === 'ENOENT') await readHeader(folder);
      if (code === 'ENOENT' || code === 'ELOOP') {
        throw new BackupError('damaged', { cause: error });
      }
      throw error;
    }
    if (content.length !== size || sha256(content) !== expected) {
      throw new BackupError('damaged');
    }
    if (name === DATABASE_PART || name === CONFIG_PART) {
      openPart(manifest, name, content, cipher);
    }
  }
  return manifest;
}

export function openPart(
  { id }: Manifest,
  name: string,
  content: Buffer,
  cipher: Cipher,
): Buffer {
  try {
    return cipher.openBackup(partPlace(id, name), content);
  } catch {
    throw new BackupError('damaged');
  }
}

/** A link could bring backups, or the deletion of them, to any other place. */
function refuseLink(root: string) {
  if (!isFreeOrFolder(root)) throw new BackupError('no_access');
}

/**
 * Builds a backup under another name, and gives it the real one only when it
 * is complete and was read again. So an interrupted one never looks usable.
 */
export async function buildBackup(
  root: string,
  name: string,
  cipher: Cipher,
  build: (folder: string) => Promise<void> | void,
): Promise<Manifest> {
  refuseLink(root);
  await mkdir(root, { recursive: true, mode: 0o700 });
  const checkRoot = pinFolder(root);
  const work = join(root, UNFINISHED + randomUUID());
  await mkdir(join(work, 'files'), { recursive: true, mode: 0o700 });
  try {
    await build(work);
    await syncFolder(join(work, 'files'));
    await syncFolder(work);
    const manifest = await verifyBackup(work, cipher);
    checkRoot();
    await rename(work, join(root, name));
    await syncFolder(root);
    return manifest;
  } catch (error) {
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
}

/** The same backup in another place. */
export async function copyBackup(
  from: string,
  root: string,
  name: string,
  cipher: Cipher,
): Promise<Manifest> {
  return buildBackup(root, name, cipher, async (work) => {
    const { parts } = openManifest(await readHeader(from), cipher);
    for (const part of parts) {
      await copyPart(join(from, part.name), join(work, part.name));
    }
    await copyPart(join(from, MANIFEST), join(work, MANIFEST));
  });
}

/** Names of all complete backups in a folder. */
export async function backupNames(root: string): Promise<string[]> {
  refuseLink(root);
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && isBackupName(entry.name))
      .map(({ name }) => name);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

/** Under another name first, so that no half of it stays in the list. */
export async function deleteBackup(root: string, name: string) {
  if (!isBackupName(name)) throw new BackupError('failed');
  refuseLink(root);
  const doomed = join(root, UNFINISHED + randomUUID());
  await rename(join(root, name), doomed);
  await rm(doomed, { recursive: true });
}

/** What an interrupted backup or deletion has left. */
export async function removeUnfinished(root: string) {
  refuseLink(root);
  const names = await readdir(root).catch(() => []);
  for (const name of names) {
    if (name.startsWith(UNFINISHED)) {
      await rm(join(root, name), { recursive: true, force: true });
    }
  }
}
