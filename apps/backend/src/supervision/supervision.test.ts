import {
  chmodSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Control } from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pauseFile } from '../storage/dataDirectory.ts';
import { createControl } from './control.ts';
import {
  createPauseFile,
  createPauseMemory,
  type PauseStore,
} from './pauseFile.ts';

describe('emergency pause', () => {
  function controlWith(store: PauseStore) {
    const calls: string[] = [];
    const control = createControl({
      ai: {
        pause: () => calls.push('pause'),
        resume: () => calls.push('resume'),
      },
      store,
      onChange: (state: Control) => calls.push(String(state.paused)),
    });
    return { control, calls };
  }
  const idOf = (state: Control) => (state.paused ? state.id : '');

  it('survives a restart, until exactly this pause is ended', () => {
    const store = createPauseMemory();
    controlWith(store).control.pause();
    const { control, calls } = controlWith(store);
    expect(control.state().paused).toBe(true);
    expect(calls).toEqual(['pause']);
    expect(control.resume('another')).toBe(false);
    expect(control.resume(idOf(control.state()))).toBe(true);
    expect(controlWith(store).control.state()).toEqual({ paused: false });
  });

  it('is one pause, however often the button is pressed', () => {
    const { control, calls } = controlWith(createPauseMemory());
    control.pause();
    const id = idOf(control.state());
    control.pause();
    expect(idOf(control.state())).toBe(id);
    expect(calls).toEqual(['pause', 'true']);
    // An older window can't end the next pause.
    control.resume(id);
    control.pause();
    expect(control.resume(id)).toBe(false);
  });

  it('stops the work even if it can not be saved', () => {
    const full = () => {
      throw new Error('disk full');
    };
    const { control, calls } = controlWith({
      ...createPauseMemory(),
      save: full,
    });
    expect(() => {
      control.pause();
    }).toThrow();
    expect(control.state().paused).toBe(true);
    expect(calls).toContain('pause');
  });

  it('stays if its end can not be saved', () => {
    const { control, calls } = controlWith({
      ...createPauseMemory(),
      clear: () => {
        throw new Error('no access');
      },
    });
    control.pause();
    expect(() => control.resume(idOf(control.state()))).toThrow();
    expect(control.state().paused).toBe(true);
    expect(calls).not.toContain('resume');
  });

  describe('file', () => {
    let folder: string;
    beforeEach(() => {
      folder = mkdtempSync(join(tmpdir(), 'office-test-'));
    });
    afterEach(() => {
      rmSync(folder, { recursive: true });
    });

    it('is private, and is removed at the end', () => {
      const path = pauseFile(folder);
      const file = createPauseFile(path);
      expect(file.load()).toBeUndefined();
      const pause = { paused: true, id: 'one', since: 5 } as const;
      file.save(pause);
      expect(file.load()).toEqual(pause);
      expect(statSync(path).mode & 0o777).toBe(0o600);
      file.clear();
      expect(file.load()).toBeUndefined();
    });

    it('means paused when it can not be understood', () => {
      const path = pauseFile(folder);
      for (const text of ['', '{', '{"paused":false}', '[]']) {
        writeFileSync(path, text);
        expect(createPauseFile(path).load()?.paused, text).toBe(true);
      }
      chmodSync(path, 0o000);
      expect(createPauseFile(path).load()?.paused).toBe(true);
    });

    it('is never in the source tree', () => {
      expect(() => pauseFile(import.meta.dirname)).toThrow('source tree');
    });
  });
});
