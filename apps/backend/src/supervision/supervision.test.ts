import {
  chmodSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isControl, type Control, type StopPart } from '@office/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AuditEvent } from '../audit/events.ts';
import { pauseFile } from '../storage/dataDirectory.ts';
import { createControl, NOTHING_TO_STOP } from './control.ts';
import {
  createPauseFile,
  createPauseMemory,
  type PauseStore,
} from './pauseFile.ts';

describe('emergency pause', () => {
  type Part = 'ai' | 'approvals' | 'tasks' | 'meetings' | 'sessions';
  const fail = () => {
    throw new Error('broken');
  };

  /** Every part is a stand-in that says what it was told. */
  function controlWith(store: PauseStore) {
    const calls: string[] = [];
    const events: AuditEvent[] = [];
    const shown: Control[] = [];
    /** What a part answers: a number, or undefined if it can't save. */
    const answers: Record<Part, () => number | undefined> = {
      ai: () => undefined,
      approvals: () => 1,
      tasks: () => 2,
      meetings: () => 3,
      sessions: () => 4,
    };
    const stops = {
      ai: NOTHING_TO_STOP,
      deletion: NOTHING_TO_STOP,
    };
    const tell = (part: Part) => () => {
      calls.push(part);
      return answers[part]();
    };
    const control = createControl({
      ai: {
        pause: tell('ai'),
        resume: () => calls.push('resume'),
        stops: () => stops.ai,
      },
      deletion: {
        halt: () => calls.push('deletion'),
        stops: () => stops.deletion,
      },
      parts: {
        approvals: tell('approvals'),
        tasks: tell('tasks'),
        meetings: tell('meetings'),
      },
      auth: {
        signOutEverywhere: tell('sessions'),
        finishSignOut: tell('sessions'),
      },
      store,
      live: {
        publish: (event) => {
          if (event.type === 'control') shown.push(event.control);
        },
        add: () => undefined,
      },
      audit: { record: (event) => events.push(event), demand: fail },
    });
    const lineOf = (part: StopPart) => {
      const state = control.state();
      return state.paused
        ? state.report?.find((one) => one.part === part)
        : undefined;
    };
    return { control, calls, events, shown, answers, stops, lineOf };
  }
  const idOf = (state: Control) => (state.paused ? state.id : '');
  const NONE_HELD = { approvals: 0, tasks: 0, meetings: 0 };

  it('survives a restart, until exactly this pause is ended', () => {
    const store = createPauseMemory();
    controlWith(store).control.pause();
    const { control, calls } = controlWith(store);
    expect(control.state().paused).toBe(true);
    expect(calls).toEqual(['ai']);
    expect(control.resume('another')).toBe('outdated');
    expect(control.resume(idOf(control.state()))).toBeUndefined();
    expect(controlWith(store).control.state()).toEqual({ paused: false });
  });

  it('is one pause, however often the button is pressed', () => {
    const { control, calls, events } = controlWith(createPauseMemory());
    control.pause();
    const id = idOf(control.state());
    control.pause();
    expect(idOf(control.state())).toBe(id);
    expect(calls.filter((one) => one === 'ai')).toHaveLength(1);
    expect(events).toEqual([{ type: 'office-paused' }]);
    // An older window can't end the next pause.
    control.resume(id);
    control.pause();
    expect(control.resume(id)).toBe('outdated');
  });

  it('reports how many have stopped, and leaves sessions alone', () => {
    const { control, shown } = controlWith(createPauseMemory());
    control.pause();
    const line = (part: string, stopped: number) => ({
      part,
      stopped,
      pending: 0,
      unconfirmed: false,
    });
    expect(control.state()).toMatchObject({
      report: [
        line('ai', 0),
        line('deletion', 0),
        line('approvals', 1),
        line('tasks', 2),
        line('meetings', 3),
        line('state', 0),
      ],
    });
    // At once, and then with the report.
    expect(shown).toHaveLength(2);
    expect(shown[0]).not.toHaveProperty('report');
    expect(shown.every(isControl)).toBe(true);
  });

  it.each(['ai', 'approvals', 'tasks', 'meetings', 'sessions'] as const)(
    'stops everything else if this fails: %s',
    (broken) => {
      for (const failure of [fail, () => undefined]) {
        const { control, calls, answers, lineOf, events } =
          controlWith(createPauseMemory());
        answers[broken] = failure;
        control.pause({ signOut: true });
        expect(calls).toEqual([
          'ai',
          'deletion',
          'approvals',
          'tasks',
          'meetings',
          'sessions',
        ]);
        if (broken === 'ai') continue;
        for (const part of [
          'approvals',
          'tasks',
          'meetings',
          'sessions',
        ] as const) {
          expect(lineOf(part)?.unconfirmed, part).toBe(part === broken);
        }
        expect(events.at(-1)).toEqual({ type: 'stop-unconfirmed' });
      }
    },
  );

  it('tries again what could not be saved, and nothing else', () => {
    const { control, calls, answers, lineOf, events } =
      controlWith(createPauseMemory());
    answers.tasks = () => undefined;
    control.pause();
    calls.length = 0;
    control.retry();
    expect(calls).toEqual(['tasks']);
    expect(lineOf('tasks')?.unconfirmed).toBe(true);
    answers.tasks = () => 5;
    control.retry();
    expect(lineOf('tasks')).toMatchObject({ stopped: 5, unconfirmed: false });
    calls.length = 0;
    control.retry();
    expect(calls).toEqual([]);
    // Said once.
    expect(events.map(({ type }) => type)).toEqual([
      'office-paused',
      'stop-unconfirmed',
    ]);
  });

  it('can not be ended while stored work could go on by itself', () => {
    const store = createPauseMemory();
    const { control, calls, answers } = controlWith(store);
    answers.tasks = () => undefined;
    control.pause();
    const id = idOf(control.state());
    expect(control.resume(id)).toBe('stop_unconfirmed');
    expect(control.state().paused).toBe(true);
    expect(store.load()).toBeDefined();
    expect(calls).not.toContain('resume');
    answers.tasks = () => 0;
    expect(control.resume(id)).toBeUndefined();
  });

  it('follows what ends later, or not in time', () => {
    const store = createPauseMemory();
    const { control, stops, lineOf } = controlWith(store);
    stops.ai = { stopped: 1, pending: 2, unconfirmed: false };
    control.pause();
    expect(lineOf('ai')).toMatchObject({ stopped: 1, pending: 2 });
    stops.ai = { stopped: 2, pending: 0, unconfirmed: true };
    control.follow();
    expect(lineOf('ai')).toMatchObject({ stopped: 2, unconfirmed: true });
    expect(store.load()?.report).toEqual(
      (control.state() as { report: unknown }).report,
    );
  });

  it('never calls certain what a restart has cut off', () => {
    const store = createPauseMemory();
    const before = controlWith(store);
    before.stops.ai = { stopped: 1, pending: 1, unconfirmed: false };
    before.control.pause();
    const { control, lineOf } = controlWith(store);
    control.start({ approvals: 0, tasks: 1, meetings: undefined });
    control.stop();
    expect(lineOf('ai')).toMatchObject({
      stopped: 1,
      pending: 0,
      unconfirmed: true,
    });
    // What was held only at the start counts too.
    expect(lineOf('tasks')).toMatchObject({ stopped: 3, unconfirmed: false });
    expect(lineOf('meetings')).toMatchObject({ unconfirmed: true });
  });

  it('ends the sessions after a restart if that was not saved', () => {
    const store = createPauseMemory();
    const before = controlWith(store);
    before.answers.sessions = () => undefined;
    before.control.pause({ signOut: true });
    const { control, calls, lineOf } = controlWith(store);
    control.start(NONE_HELD);
    control.stop();
    expect(calls).toContain('sessions');
    expect(lineOf('sessions')).toMatchObject({ stopped: 4 });
  });

  it('from the terminal stops the same, and is recorded once', () => {
    const store = createPauseMemory();
    const { control, calls, events } = controlWith(store);
    control.check();
    expect(control.state().paused).toBe(false);
    store.save({ paused: true, id: 'theirs', since: 7, fromTerminal: true });
    control.check();
    control.check();
    expect(control.state()).toMatchObject({ id: 'theirs', since: 7 });
    expect(calls).toEqual(['ai', 'deletion', 'approvals', 'tasks', 'meetings']);
    expect(events).toEqual([{ type: 'office-paused-in-terminal' }]);
    const after = controlWith(store);
    after.control.start(NONE_HELD);
    after.control.stop();
    expect(after.events).toEqual([]);
  });

  it('from the terminal is recorded at the next start of a closed office', () => {
    const { control, events } = controlWith(
      createPauseMemory({
        paused: true,
        id: 'theirs',
        since: 7,
        fromTerminal: true,
      }),
    );
    control.start(NONE_HELD);
    control.stop();
    expect(events).toEqual([{ type: 'office-paused-in-terminal' }]);
  });

  it('stops the work even if it can not be saved, and says so', () => {
    const store = createPauseMemory();
    const { save } = store;
    store.save = fail;
    const { control, calls, lineOf } = controlWith(store);
    control.pause();
    expect(control.state().paused).toBe(true);
    expect(calls).toContain('meetings');
    expect(lineOf('state')?.unconfirmed).toBe(true);
    store.save = save;
    control.retry();
    expect(lineOf('state')?.unconfirmed).toBe(false);
    expect(store.load()?.report).toBeDefined();
  });

  it('stays if its end can not be saved', () => {
    const { control, calls } = controlWith({
      ...createPauseMemory(),
      clear: fail,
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
      for (const text of [
        '',
        '{',
        '{"paused":false}',
        '[]',
        '{"paused":true,"id":"x","since":1,"report":[{"part":"x"}]}',
      ]) {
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
