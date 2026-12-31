import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  commitRestore,
  finishRestore,
  isRestorePending,
} from './restoreJournal.ts';

/** The computer stops before this change to the disk. */
const crash = vi.hoisted(() => ({ before: Infinity }));
vi.mock('node:fs', async (original) => {
  const real = await original<typeof fs>();
  const step =
    <Args extends unknown[], Result>(work: (...args: Args) => Result) =>
    (...args: Args) => {
      if (crash.before-- <= 0) throw new Error('synthetic crash');
      return work(...args);
    };
  return {
    ...real,
    renameSync: step(real.renameSync),
    rmSync: step(real.rmSync),
    mkdirSync: step(real.mkdirSync),
    // Slow, and it can't change the result here.
    fsyncSync: () => {},
  };
});

let base: string;
const put = (name: string, text: string) => {
  const path = join(base, name);
  fs.mkdirSync(join(path, '..'), { recursive: true });
  fs.writeFileSync(path, text);
};
const everything = () =>
  Object.fromEntries(
    fs
      .readdirSync(base, { recursive: true, withFileTypes: true })
      // What an interrupted write leaves is never read.
      .filter((entry) => entry.isFile() && !entry.name.endsWith('.tmp'))
      .map((entry) => {
        const path = join(entry.parentPath, entry.name);
        return [path.slice(base.length + 1), fs.readFileSync(path, 'utf8')];
      }),
  );

beforeEach(() => {
  crash.before = Infinity;
  base = fs.mkdtempSync(join(tmpdir(), 'office-test-'));
  put('database/office.db', 'old');
  put('database/office.db-wal', 'old');
  put('database/office.db-shm', 'old');
  put('database/office-keys.json', 'old');
  put('database/office-version-6.db.encrypted', 'copy');
  put('files/one.encrypted', 'old');
  put('ai-settings.json', 'old');
  put('paused.json', 'stays');
  put('restore-staging/database/office.db', 'new');
  put('restore-staging/database/office-keys.json', 'new');
  put('restore-staging/files/two.encrypted', 'new');
  put('restore-staging/backup-settings.json', 'new');
});
afterEach(() => {
  crash.before = Infinity;
  fs.rmSync(base, { recursive: true });
});

const RESTORED = {
  'database/office.db': 'new',
  'database/office-keys.json': 'new',
  'database/office-version-6.db.encrypted': 'copy',
  'files/two.encrypted': 'new',
  'backup-settings.json': 'new',
  'paused.json': 'stays',
};
const now = Date.UTC(2030, 0, 1);
const commit = (keepAside = false) => {
  commitRestore(base, { keepAside, remove: ['ai-settings.json'], now });
};

describe('putting restored data in place', () => {
  it('replaces all of it and leaves nothing behind', () => {
    commit();
    expect(everything()).toEqual(RESTORED);
    expect(finishRestore(base)).toBe(false);
  });

  it('can keep what was there', () => {
    commit(true);
    const aside = 'replaced-20300101000000000';
    expect(everything()).toEqual({
      ...RESTORED,
      [`${aside}/database/office.db`]: 'old',
      [`${aside}/database/office.db-wal`]: 'old',
      [`${aside}/database/office-keys.json`]: 'old',
      [`${aside}/files/one.encrypted`]: 'old',
      [`${aside}/ai-settings.json`]: 'old',
    });
  });

  it('ends the same after a crash before any step, also a second one', () => {
    let crashes = 0;
    for (let step = 0; ; step++) {
      const before = everything();
      crash.before = step;
      let finished = false;
      try {
        commit();
        finished = true;
      } catch {
        crashes++;
      }
      if (isRestorePending(base)) {
        crash.before = 1;
        try {
          finishRestore(base);
        } catch {
          // Finished by the next one.
        }
        crash.before = Infinity;
        expect(finishRestore(base)).toBe(true);
        expect(everything()).toEqual(RESTORED);
      } else if (!finished) {
        // It was not decided yet, so nothing has changed.
        crash.before = Infinity;
        expect(everything()).toEqual(before);
      }
      if (finished) break;
      crash.before = Infinity;
      fs.rmSync(base, { recursive: true });
      fs.mkdirSync(base);
      for (const [name, text] of Object.entries(START)) put(name, text);
    }
    expect(crashes).toBeGreaterThan(10);
  });

  it('does nothing with a damaged journal', () => {
    for (const text of ['{}', '{"format":1,"aside":"../x"}', 'x']) {
      put('restore.json', text);
      const before = everything();
      expect(() => finishRestore(base)).toThrow();
      expect(everything()).toEqual(before);
    }
  });
});

const START = {
  'database/office.db': 'old',
  'database/office.db-wal': 'old',
  'database/office-keys.json': 'old',
  'database/office-version-6.db.encrypted': 'copy',
  'files/one.encrypted': 'old',
  'ai-settings.json': 'old',
  'paused.json': 'stays',
  'restore-staging/database/office.db': 'new',
  'restore-staging/database/office-keys.json': 'new',
  'restore-staging/files/two.encrypted': 'new',
  'restore-staging/backup-settings.json': 'new',
};
