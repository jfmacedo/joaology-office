import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  backupNames,
  buildBackup,
  deleteBackup,
  removeUnfinished,
} from '../backups/format.ts';
import { createCipher, createKey } from './cipher.ts';
import { openDatabaseFolder, openFilesFolder } from './dataDirectory.ts';
import { preparePrivateFile } from './files.ts';
import {
  isFreeOrFolder,
  isInside,
  isUnchanged,
  pinFolder,
  plainFile,
  readPlainFile,
} from './paths.ts';

let root: string;
let inside: string;
let outside: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'office-test-')));
  inside = join(root, 'inside');
  outside = join(root, 'outside');
  mkdirSync(inside);
  mkdirSync(outside);
});
afterEach(() => {
  rmSync(root, { recursive: true });
});

describe('a place', () => {
  it('is judged by where it really leads', () => {
    symlinkSync(outside, join(inside, 'link'));
    expect(isInside(join(inside, 'a', 'b'), inside)).toBe(true);
    expect(isInside(inside, inside)).toBe(true);
    expect(isInside(join(inside, '..', 'outside'), inside)).toBe(false);
    expect(isInside(join(inside, 'link', 'new'), inside)).toBe(false);
    expect(isInside(join(inside, '..name'), inside)).toBe(true);
    expect(isInside(`${inside}-other`, inside)).toBe(false);
  });

  it('is refused if a link on the way leads to nothing', () => {
    symlinkSync(join(root, 'nowhere'), join(inside, 'link'));
    expect(() => isInside(join(inside, 'link', 'new'), inside)).toThrow(
      'leads to nothing',
    );
  });
});

describe('a folder that the office uses', () => {
  it('must stay the same one', () => {
    const check = pinFolder(inside);
    expect(check).not.toThrow();
    renameSync(inside, join(root, 'moved'));
    expect(check).toThrow('replaced');
    mkdirSync(inside);
    expect(check).toThrow('replaced');
    rmSync(inside, { recursive: true });
    symlinkSync(join(root, 'moved'), inside);
    expect(check).toThrow('replaced');
    expect(() => pinFolder(inside)).toThrow('Not a folder');
  });

  it.each([
    ['database', openDatabaseFolder],
    ['files', openFilesFolder],
  ])('is no link: %s', (name, open) => {
    symlinkSync(outside, join(inside, name));
    expect(() => open(inside)).toThrow('must be a real folder');
    expect(readdirSync(outside)).toEqual([]);
  });
});

describe('a file that the office reads', () => {
  it('is a plain one with a single name', () => {
    const path = join(inside, 'a');
    writeFileSync(path, 'text');
    expect(readPlainFile(path, 4)?.toString()).toBe('text');
    expect(readPlainFile(path, 5)).toBeUndefined();
    linkSync(path, join(outside, 'second'));
    expect(readPlainFile(path, 4)).toBeUndefined();
    expect(plainFile(path)).toBeUndefined();
    symlinkSync(path, join(inside, 'link'));
    expect(() => readPlainFile(join(inside, 'link'), 4)).toThrow('ELOOP');
    expect(plainFile(join(inside, 'link'))).toBeUndefined();
  });

  it('is noticed when it was replaced', () => {
    const path = join(inside, 'a');
    writeFileSync(path, 'text');
    const before = plainFile(path)!;
    expect(isUnchanged(path, before)).toBe(true);
    renameSync(path, join(outside, 'a'));
    symlinkSync(join(outside, 'a'), path);
    expect(isUnchanged(path, before)).toBe(false);
  });

  it('is never prepared through a link', () => {
    const target = join(outside, 'target');
    writeFileSync(target, 'text', { mode: 0o644 });
    symlinkSync(target, join(inside, 'link'));
    expect(() => {
      preparePrivateFile(join(inside, 'link'));
    }).toThrow('ELOOP');
  });
});

describe('a folder of backups', () => {
  const NAME = 'office-backup-20300101-000000-0123abcd';

  it('is never a link, neither to write, read nor delete', async () => {
    mkdirSync(join(outside, NAME));
    mkdirSync(join(outside, '.unfinished-x'));
    const link = join(inside, 'backups');
    symlinkSync(outside, link);
    expect(isFreeOrFolder(link)).toBe(false);
    const cipher = createCipher('test', createKey());
    const problem = { problem: 'no_access' };
    await expect(
      buildBackup(link, NAME, cipher, () => undefined),
    ).rejects.toMatchObject(problem);
    await expect(backupNames(link)).rejects.toMatchObject(problem);
    await expect(deleteBackup(link, NAME)).rejects.toMatchObject(problem);
    await expect(removeUnfinished(link)).rejects.toMatchObject(problem);
    expect(readdirSync(outside).toSorted()).toEqual(['.unfinished-x', NAME]);
  });

  it.each(['..', '../outside', 'office-backup-x', `${NAME}/..`, ''])(
    'deletes nothing with another name: %j',
    async (name) => {
      await expect(deleteBackup(inside, name)).rejects.toMatchObject({
        problem: 'failed',
      });
    },
  );
});
