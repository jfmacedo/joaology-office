import {
  chmodSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APPROVAL_MINUTES, type Control } from '@office/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGateway, ENABLED_TOOLS } from '../security/gateway.ts';
import type { Grants } from '../security/policy.ts';
import { pauseFile } from '../storage/dataDirectory.ts';
import { createApprovals } from './approvals.ts';
import { createControl } from './control.ts';
import {
  createPauseFile,
  createPauseMemory,
  type PauseStore,
} from './pauseFile.ts';

const caller = { agentId: 'agent-01', taskId: 'task-1' };
const email = (to: string) =>
  JSON.stringify({
    tool: 'email.send',
    parameters: { to, subject: 'Synthetic', body: 'Hi' },
  });

function approvalsWith({
  enabled = true,
  paused = () => false,
}: { enabled?: boolean; paused?: () => boolean } = {}) {
  const clock = { now: 1_000 };
  const events: string[] = [];
  const approvals = createApprovals({
    isPaused: paused,
    onChange: () => undefined,
    onEvent: (_request, event) => events.push(event),
    now: () => clock.now,
    ...(enabled && {
      gateway: createGateway({ enabledTools: new Set(['email.send']) }),
    }),
  });
  return { approvals, clock, events };
}

describe('approvals after a permission was taken away', () => {
  it('are withdrawn, and can no longer be given', () => {
    const grants = new Map([
      ['agent-01', { 'email.send': { 'external-email': 'approval' } }],
    ] as const);
    const events: string[] = [];
    const policy: { get: (id: string) => Grants | undefined } = {
      get: (id) => (id === 'agent-01' ? grants.get(id) : undefined),
    };
    const approvals = createApprovals({
      isPaused: () => false,
      onChange: () => undefined,
      onEvent: (_request, event) => events.push(event),
      gateway: createGateway({ enabledTools: new Set(['email.send']), policy }),
    });
    approvals.propose(caller, email('someone@example.com'));
    approvals.recheck();
    const [request] = approvals.pending();
    expect(request).toBeDefined();
    grants.clear();
    // Even if nobody has checked it in between.
    expect(approvals.decide(request!.id, request!.digest, 'approve')).toBe(
      false,
    );
    expect(approvals.pending()).toEqual([]);
    expect(events.at(-1)).toBe('approval-cancelled');
  });
});

describe('approvals', () => {
  it('keep the exact details, and count once', () => {
    const { approvals, events } = approvalsWith();
    approvals.propose(caller, email('someone@example.com'));
    const [request] = approvals.pending();
    expect(request).toMatchObject({
      agentId: 'agent-01',
      tool: 'email.send',
      parameters: { to: 'someone@example.com' },
      test: false,
    });
    const { id, digest } = request!;
    expect(approvals.decide(id, digest, 'approve')).toBe(true);
    expect(approvals.decide(id, digest, 'approve')).toBe(false);
    expect(events).toEqual(['approval-requested', 'approval-approved']);
  });

  it('fit no other details', () => {
    const { approvals } = approvalsWith();
    approvals.propose(caller, email('one@example.com'));
    approvals.propose(caller, email('two@example.com'));
    const [one, two] = approvals.pending();
    expect(one!.digest).not.toBe(two!.digest);
    expect(approvals.decide(one!.id, two!.digest, 'approve')).toBe(false);
    expect(approvals.pending()).toHaveLength(2);
  });

  it('expire after 60 minutes, also when the timer is late', () => {
    const { approvals, clock, events } = approvalsWith();
    approvals.propose(caller, email('someone@example.com'));
    const { id, digest } = approvals.pending()[0]!;
    expect(APPROVAL_MINUTES).toBe(60);
    clock.now += 60 * 60_000;
    expect(approvals.decide(id, digest, 'approve')).toBe(false);
    expect(events.at(-1)).toBe('approval-expired');
  });

  it('disappear by themselves in time', () => {
    vi.useFakeTimers();
    try {
      const { approvals, clock } = approvalsWith();
      approvals.propose(caller, email('someone@example.com'));
      clock.now += 60 * 60_000;
      vi.advanceTimersByTime(60 * 60_000);
      expect(approvals.pending()).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ask the same thing once, and not without end', () => {
    const { approvals } = approvalsWith();
    for (let count = 0; count < 25; count++) {
      approvals.propose(caller, email('same@example.com'));
    }
    expect(approvals.pending()).toHaveLength(1);
    const outcomes = Array.from({ length: 25 }, (_, index) =>
      approvals.propose(caller, email(`person${index}@example.com`)),
    );
    expect(approvals.pending()).toHaveLength(20);
    expect(outcomes.at(-1)).toEqual({ outcome: 'denied', reason: 'too_many' });
  });

  it('never override a refusal of the gateway', () => {
    expect(ENABLED_TOOLS.has('email.send')).toBe(false);
    const off = approvalsWith({ enabled: false }).approvals;
    expect(off.propose(caller, email('a@example.com'))).toEqual({
      outcome: 'denied',
      reason: 'tool_disabled',
    });
    const { approvals } = approvalsWith();
    // Will may not send e-mail, and nobody may decide about approvals.
    approvals.propose(
      { ...caller, agentId: 'agent-02' },
      email('a@example.com'),
    );
    approvals.propose(
      caller,
      JSON.stringify({ tool: 'approval.decide', parameters: {} }),
    );
    expect([...off.pending(), ...approvals.pending()]).toEqual([]);
  });

  it('are neither made nor decided during a pause', () => {
    let paused = false;
    const { approvals } = approvalsWith({ paused: () => paused });
    approvals.propose(caller, email('someone@example.com'));
    const { id, digest } = approvals.pending()[0]!;
    paused = true;
    expect(approvals.decide(id, digest, 'approve')).toBe(false);
    expect(approvals.proposeTest()).toEqual({
      outcome: 'denied',
      reason: 'paused',
    });
    approvals.cancelAll();
    expect(approvals.pending()).toEqual([]);
  });

  it('can be tried while every real tool is off', () => {
    const { approvals } = approvalsWith({ enabled: false });
    expect(approvals.proposeTest().outcome).toBe('approval_required');
    expect(approvals.pending()).toMatchObject([{ test: true }]);
  });
});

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
