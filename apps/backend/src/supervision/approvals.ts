import { createHash, randomUUID } from 'node:crypto';
import {
  INITIAL_TEAM,
  type ApprovalDecision,
  type ApprovalEvent,
  type ApprovalRequest,
  type Task,
} from '@office/shared';
import { AUDIT_RETENTION } from '../audit/audit.ts';
import type { AuditEvent } from '../audit/events.ts';
import { NO_AUDIT, type Recorder } from '../audit/recorder.ts';
import {
  createGateway,
  type Caller,
  type Decision,
  type DenialReason,
  type Gateway,
} from '../security/gateway.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { APPROVAL_LIFETIME } from '../storage/migrations.ts';
import {
  createApprovalStore,
  type Approval,
  type ApprovalOutcome,
  type WithdrawalReason,
} from './approvalStore.ts';

/** Few enough to read, with the approved ones. More are refused. */
const MOST_OPEN = 20;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Clocks are corrected by a little now and then. */
const TOLERANCE = 5_000;
/** An approval counts only for a task that is still to be done. */
const ACTIVE: readonly Task['state'][] = [
  'queued',
  'running',
  'awaiting_approval',
];
/** What they do depends on the content of one file. */
const FILE_TOOLS: readonly string[] = ['file.read', 'file.delete', 'code.edit'];

type Refusal = DenialReason | 'paused' | 'too_many';
export type Proposal =
  | Exclude<Decision, { outcome: 'denied' }>
  | { outcome: 'denied'; reason: Refusal };

/** One exact operation. Everything is set by the backend. */
export interface Wanted {
  caller: Caller;
  /** The tool and its parameters, checked by the gateway each time. */
  modelText: string;
  /** For every tool that works with a file. */
  fileId?: string;
  /** The one that was opened, if it was. Any other is refused. */
  version?: number;
}

/** A file as it is now. */
export interface FileIdentity {
  version: number;
  checksum: string;
  area: string;
  path: string;
  agentId: string | null;
}

/** Whether everything that a task needs is approved. */
export type Answer = 'approved' | 'waiting' | 'refused' | 'too_many';

export type Consumption<Result> =
  | { ok: true; approvalIds: readonly string[]; result: Result }
  | { ok: false; reason: Refusal | 'no_approval' };

interface ApprovalsOptions {
  storage: Storage;
  gateway: Gateway;
  isPaused: () => boolean;
  /** Whether the CEO is still signed in there. */
  isSessionOpen: (sessionId: string) => boolean;
  taskOf: (taskId: string) => Task | undefined;
  fileOf: (fileId: string) => FileIdentity | undefined;
  /** Whether nothing but the approval is missing to read this file. */
  onlyNeedsApproval: (caller: Caller, fileId: string) => boolean;
  /** Everything that waits, after every change. */
  onChange: (pending: readonly ApprovalRequest[]) => void;
  onEvent: (request: ApprovalRequest, event: ApprovalEvent) => void;
  /** The same for the task that waits for it, with the reason of its end. */
  onTaskEvent?: (
    taskId: string,
    event: ApprovalEvent,
    reason: string | null,
  ) => void;
  audit?: Recorder;
  onProblem?: ((problem: string) => void) | undefined;
  now?: () => number;
}

interface Happened {
  approval: Approval;
  /** Undefined for a use, which the task shows. */
  event?: ApprovalEvent;
  /** An approved one that only ends is no news for a test. */
  wasApproved: boolean;
}

/** Decides only about the synthetic request below, and runs nothing. */
const TEST_GATEWAY = createGateway({ enabledTools: new Set(['email.send']) });
const TEST_CALLER: Caller = {
  agentId: INITIAL_TEAM.employees[0]?.id ?? '',
  taskId: 'approval-test',
};
const TEST_PROPOSAL = JSON.stringify({
  tool: 'email.send',
  parameters: {
    to: 'someone@example.com',
    subject: 'Test of the approval controls',
    body: 'This is only a test. Nothing is sent, whatever you decide.',
  },
});

const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** Whatever changes the meaning of a task, and not how far it is. */
const printOf = (task: Task) => [
  task.id,
  task.assigneeId,
  task.title,
  task.description,
  task.files ?? [],
  task.coordinate ?? false,
  task.model ?? null,
];

const ids = ({ id: approvalId, agentId, tool, scope }: Approval) => ({
  approvalId,
  agentId,
  tool,
  scope,
});

/** Without the details of the operation, such as an address or a path. */
export const approvalEntry = (
  approval: Approval,
  type: ApprovalEvent | 'approval-consumed',
  missionId?: string,
): AuditEvent => ({
  type,
  ...ids(approval),
  ...(approval.taskId !== null && { taskId: approval.taskId }),
  ...(missionId !== undefined && { missionId }),
  ...(approval.fileId !== null && { fileId: approval.fileId }),
  ...(approval.reason !== null && { reason: approval.reason }),
  ...(approval.test && { test: 1 }),
});

const requestOf = ({ details, ...approval }: Approval): ApprovalRequest => ({
  id: approval.id,
  agentId: approval.agentId,
  ...(approval.taskId !== null && { taskId: approval.taskId }),
  tool: approval.tool,
  scope: approval.scope,
  parameters: details?.parameters ?? {},
  digest: details?.digest ?? '',
  at: approval.requestedAt,
  expiresAt: approval.expiresAt,
  test: approval.test,
});

/**
 * Requests that wait for the CEO, and what was decided. An approval is for one
 * exact operation and for one use. It never adds a permission: the gateway has
 * to ask for it, before the request, before the decision and before the use.
 *
 * Every step is one transaction. It first ends whatever no longer counts, so
 * nothing here depends on a timer. What can't be saved doesn't happen.
 */
export function createApprovals({
  storage,
  gateway,
  isPaused,
  isSessionOpen,
  taskOf,
  fileOf,
  onlyNeedsApproval,
  onChange,
  onEvent,
  onTaskEvent = () => {},
  audit = NO_AUDIT,
  onProblem = () => {},
  now = Date.now,
}: ApprovalsOptions) {
  const { database } = storage;
  const store = createApprovalStore(storage);
  /** Until the first step: nothing that was approved before the start counts. */
  let restarted = true;
  /** Everything has to end, also if that could not be saved at once. */
  let ending: WithdrawalReason | undefined;
  /** They never count again, whatever is put back into the database. */
  const over = new Set<string>();
  let isStopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let daily: ReturnType<typeof setInterval> | undefined;
  let cleanedAt: number | undefined;

  const missionOf = ({ taskId }: Approval) => {
    try {
      return taskId === null ? undefined : taskOf(taskId)?.part?.missionId;
    } catch {
      return undefined;
    }
  };
  const entry = (
    approval: Approval,
    type: Parameters<typeof approvalEntry>[1],
  ) => approvalEntry(approval, type, missionOf(approval));

  /**
   * What the gateway says now. If it asks for an approval, the digest covers
   * the employee, the task, the tool with all its parameters, and the ID, the
   * version and the checksum of the file.
   */
  function examine({ caller, modelText, fileId, version }: Wanted): Decision {
    const decision = gateway.decide(caller, modelText);
    if (decision.outcome !== 'approval_required') return decision;
    const deny = (reason: DenialReason): Decision => ({
      outcome: 'denied',
      reason,
    });
    const { operation } = decision;
    const task = taskOf(caller.taskId);
    if (task?.assigneeId !== caller.agentId || !ACTIVE.includes(task.state)) {
      return deny('no_task');
    }
    if (FILE_TOOLS.includes(operation.tool) !== (fileId !== undefined)) {
      return deny('invalid_parameters');
    }
    let exact: unknown = null;
    if (fileId !== undefined) {
      const file = fileOf(fileId);
      if (
        file?.area !== operation.scope ||
        file.path !== operation.parameters.path ||
        (version !== undefined && file.version !== version)
      ) {
        return deny('invalid_parameters');
      }
      // What an approval can't change: whose file it is, and what is behind it.
      if (
        (file.area === 'own-workspace' && file.agentId !== caller.agentId) ||
        (operation.tool === 'file.read' && !onlyNeedsApproval(caller, fileId))
      ) {
        return deny('out_of_scope');
      }
      exact = [fileId, file.version, file.checksum];
    }
    return {
      ...decision,
      digest: hash([decision.digest, printOf(task), exact]),
    };
  }

  /** Why exactly this no longer needs, or gets, exactly this approval. */
  function problemWith(approval: Approval): WithdrawalReason | undefined {
    const { agentId, taskId, tool, fileId, details } = approval;
    const modelText = JSON.stringify({
      tool,
      parameters: details?.parameters,
    });
    try {
      const decision = approval.test
        ? TEST_GATEWAY.decide(TEST_CALLER, modelText)
        : examine({
            caller: { agentId, taskId: taskId ?? '' },
            modelText,
            ...(fileId !== null && { fileId }),
          });
      if (decision.outcome === 'approval_required') {
        return decision.digest === details?.digest ? undefined : 'changed';
      }
      return decision.outcome === 'denied' &&
        (decision.reason === 'no_task' ||
          decision.reason === 'invalid_parameters')
        ? 'changed'
        : 'not_allowed';
    } catch {
      // Nobody can say what it would be for.
      return 'changed';
    }
  }

  /** Ends everything that doesn't count any more. Returns what is open. */
  function sweep(
    time: number,
    happened: Happened[],
  ): { open: Approval[]; at: number } {
    const { open, damaged, seen } = store.repair((id) => over.has(id));
    if (damaged > 0) {
      audit.record({ type: 'approvals-damaged', count: damaged });
      onProblem(
        'Stored requests were changed from outside or are missing. They no longer count',
      );
    }
    const isSetBack = time < seen - TOLERANCE;
    // A small correction must not make anything last longer.
    const at = isSetBack ? time : Math.max(time, seen);
    const reason = ending ?? (isPaused() ? 'paused' : undefined);
    if (isSetBack && open.length > 0) {
      audit.record({ type: 'clock-set-back' });
      onProblem('The clock was set back, so no open request counts any more');
    }
    const end = (
      approval: Approval,
      state: 'expired' | 'withdrawn',
      reason: WithdrawalReason | null = null,
    ) => {
      happened.push({
        approval: store.change(approval, { state, reason, endedAt: at }),
        event: state === 'expired' ? 'approval-expired' : 'approval-cancelled',
        wasApproved: approval.state === 'approved',
      });
    };
    const left = open.filter((approval) => {
      const { state, details } = approval;
      const isApproved = state === 'approved';
      if (reason) end(approval, 'withdrawn', reason);
      else if (isSetBack || at < approval.requestedAt - TOLERANCE) {
        end(approval, 'withdrawn', 'clock_changed');
      } else if (at >= approval.expiresAt) end(approval, 'expired');
      else if (isApproved && restarted) end(approval, 'withdrawn', 'restarted');
      else if (isApproved && !isSessionOpen(details?.sessionId ?? '')) {
        end(approval, 'withdrawn', 'signed_out');
      } else {
        const problem = problemWith(approval);
        if (!problem) return true;
        end(approval, 'withdrawn', problem);
      }
      return false;
    });
    if (restarted) {
      // It was started, and nobody knows how far it came.
      for (const one of store.history()) {
        if (one.state === 'consumed' && one.outcome === null) {
          keepOutcome(one, 'unknown');
        }
      }
    }
    // After a clock that was ahead, the right time counts again.
    if (left.length > 0) store.see(at);
    return { open: left, at };
  }

  function keepOutcome(approval: Approval, outcome: ApprovalOutcome) {
    store.change(approval, { outcome });
    audit.record({
      ...entry(approval, 'approval-consumed'),
      type: 'approval-finished',
      outcome,
    } as AuditEvent);
  }

  /** Everything or nothing, and told only when it is saved. */
  function step<Result>(
    work: (
      open: readonly Approval[],
      at: number,
      happened: Happened[],
    ) => Result,
  ): Result {
    const time = now();
    if (!Number.isSafeInteger(time) || time <= 0) {
      throw new Error('The time is not valid');
    }
    const happened: Happened[] = [];
    const result = inTransaction(database, () => {
      const { open, at } = sweep(time, happened);
      return work(open, at, happened);
    });
    restarted = false;
    ending = undefined;
    for (const { approval, event } of happened) {
      if (approval.endedAt !== null) over.add(approval.id);
      // Those that need an entry already have one.
      if (
        event &&
        event !== 'approval-requested' &&
        event !== 'approval-approved'
      ) {
        audit.record(entry(approval, event));
      }
    }
    if (happened.length > 0) {
      onChange(pending());
      for (const { approval, event, wasApproved } of happened) {
        if (event && !(approval.test && wasApproved)) {
          onEvent(requestOf(approval), event);
        }
        if (event && approval.taskId !== null) {
          onTaskEvent(approval.taskId, event, approval.reason);
        }
      }
    }
    plan();
    return result;
  }

  /**
   * For steps that nobody waits for. Returns how many have ended by it, or
   * undefined if that is not saved yet.
   */
  function quietly(): number | undefined {
    if (isStopped) return undefined;
    if (database.isTransaction) {
      setImmediate(quietly);
      return undefined;
    }
    try {
      return step((_open, _at, happened) => happened.length);
    } catch {
      onProblem('Requests could not be checked. Until then none can be used');
      plan();
      return undefined;
    }
  }

  /** At least every minute while something is open, also for the clock. */
  function plan(): void {
    clearTimeout(timer);
    timer = undefined;
    let next: number | undefined;
    try {
      const ends = store.open().map(({ expiresAt }) => expiresAt - now());
      if (ends.length > 0) next = Math.max(0, Math.min(MINUTE, ...ends));
    } catch {
      next = MINUTE;
    }
    if (ending) next = MINUTE;
    if (next !== undefined && !isStopped)
      timer = setTimeout(quietly, next).unref();
  }

  /** What the CEO can decide about now. Changes nothing. */
  function pending(): readonly ApprovalRequest[] {
    try {
      const at = now();
      return ending
        ? []
        : store
            .open()
            .filter(
              ({ state, expiresAt }) => state === 'pending' && at < expiresAt,
            )
            .map(requestOf);
    } catch {
      return [];
    }
  }

  function propose(
    { caller, fileId, ...wanted }: Wanted,
    test: boolean,
  ): Proposal {
    if (isPaused()) return { outcome: 'denied', reason: 'paused' };
    return step((everything, at, happened) => {
      // An approved test is over for everybody but the history.
      const open = everything.filter(
        (one) => !one.test || one.state === 'pending',
      );
      const decision = test
        ? TEST_GATEWAY.decide(caller, wanted.modelText)
        : examine({
            caller,
            ...wanted,
            ...(fileId !== undefined && { fileId }),
          });
      if (decision.outcome !== 'approval_required') return decision;
      const { digest, operation } = decision;
      // The same request again is still the same question.
      const isKnown = open.some(
        (one) => one.details?.digest === digest && one.test === test,
      );
      if (isKnown) return decision;
      if (open.length >= MOST_OPEN) {
        return { outcome: 'denied', reason: 'too_many' };
      }
      const approval = store.add({
        id: randomUUID(),
        agentId: operation.agentId,
        taskId: test ? null : operation.taskId,
        tool: operation.tool,
        scope: operation.scope,
        fileId: fileId ?? null,
        test,
        state: 'pending',
        reason: null,
        outcome: null,
        requestedAt: at,
        expiresAt: at + APPROVAL_LIFETIME,
        decidedAt: null,
        endedAt: null,
        details: { parameters: operation.parameters, digest },
      });
      audit.demand(entry(approval, 'approval-requested'));
      happened.push({
        approval,
        event: 'approval-requested',
        wasApproved: false,
      });
      return decision;
    });
  }

  /** Only after a step, which has ended whatever no longer counts. */
  const isApproved = (digest: string) =>
    store
      .open()
      .some(
        (one) =>
          one.state === 'approved' &&
          !one.test &&
          one.details?.digest === digest,
      );

  /**
   * The answer if all of it was asked already, without checking everything
   * that is open. Good enough to wait or to get ready, because only `consume`
   * lets anything start. Undefined if there is something to do.
   */
  function look(all: readonly Wanted[]): Answer | undefined {
    if (restarted || ending || isPaused()) return undefined;
    const at = now();
    const open = store.open();
    const states = all.map((wanted) => {
      const decision = examine(wanted);
      if (decision.outcome !== 'approval_required') return undefined;
      return open.find(
        (one) =>
          !one.test &&
          at < one.expiresAt &&
          one.details?.digest === decision.digest,
      )?.state;
    });
    if (states.includes(undefined)) return undefined;
    return states.every((state) => state === 'approved')
      ? 'approved'
      : 'waiting';
  }

  /** What is over is deleted after the same time as the audit log. */
  function clean(): void {
    try {
      const at = now();
      inTransaction(database, () => store.deleteUntil(at - AUDIT_RETENTION));
      cleanedAt = at;
    } catch {
      onProblem('Old requests could not be deleted');
    }
  }

  return {
    pending,

    /** What is over, without its details. */
    history: () => store.history(),

    /** The same, after those that are approved and not used yet. */
    decided: (): readonly Approval[] => [
      ...store
        .open()
        .filter(({ state }) => state === 'approved')
        .toReversed(),
      ...store.history(),
    ],

    /** What an agent asks for. Only what needs the CEO is kept here. */
    propose: (wanted: Wanted) => propose(wanted, false),

    /** A request that looks real, for trying the controls. */
    proposeTest: () =>
      propose({ caller: TEST_CALLER, modelText: TEST_PROPOSAL }, true),

    /**
     * Only for the CEO. Works once, and only for the exact details that were
     * shown. An approval belongs to the session in which it was given.
     */
    decide(
      id: string,
      digest: string,
      decision: ApprovalDecision,
      sessionId: string,
    ): boolean {
      return step((open, at, happened) => {
        const known = open.find(
          (one) => one.id === id && one.state === 'pending',
        );
        if (!known?.details || known.details.digest !== digest || isPaused()) {
          return false;
        }
        if (decision === 'deny') {
          happened.push({
            approval: store.change(known, {
              state: 'denied',
              decidedAt: at,
              endedAt: at,
            }),
            event: 'approval-denied',
            wasApproved: false,
          });
          return true;
        }
        if (!isSessionOpen(sessionId)) return false;
        const approval = store.change(known, {
          state: 'approved',
          decidedAt: at,
          details: { ...known.details, sessionId },
        });
        audit.demand(entry(approval, 'approval-approved'));
        happened.push({
          approval,
          event: 'approval-approved',
          wasApproved: false,
        });
        return true;
      });
    },

    /**
     * For everything that one task needs. Asks for what was not asked yet, and
     * says whether it can start.
     */
    request(all: readonly Wanted[]): Answer {
      const known = look(all);
      if (known) return known;
      let answer: Answer = 'approved';
      for (const wanted of all) {
        const proposal = propose(wanted, false);
        if (proposal.outcome === 'allowed') continue;
        if (proposal.outcome === 'denied') {
          if (proposal.reason === 'paused') return 'waiting';
          if (proposal.reason !== 'too_many') return 'refused';
          if (answer === 'approved') answer = 'too_many';
        } else if (!isApproved(proposal.digest)) answer = 'waiting';
      }
      return answer;
    },

    /**
     * Uses one approval for each of these, and starts the work in the same
     * transaction. Everything is checked again first. If anything fails,
     * nothing has started and nothing is used. `work` must not open a
     * transaction of its own, and only prepare what acts outside.
     */
    consume<Result>(
      all: readonly Wanted[],
      work: (approvalIds: readonly string[]) => Result,
    ): Consumption<Result> {
      return step((open, at, happened): Consumption<Result> => {
        if (isPaused()) return { ok: false, reason: 'paused' };
        const found: Approval[] = [];
        for (const wanted of all) {
          const decision = examine(wanted);
          if (decision.outcome === 'denied') {
            return { ok: false, reason: decision.reason };
          }
          const known =
            decision.outcome === 'approval_required' &&
            open.find(
              (one) =>
                one.state === 'approved' &&
                !one.test &&
                one.details?.digest === decision.digest,
            );
          if (!known) return { ok: false, reason: 'no_approval' };
          found.push(known);
        }
        const approvalIds = found.map((one) => {
          const used = store.change(one, { state: 'consumed', endedAt: at });
          audit.demand(entry(used, 'approval-consumed'));
          happened.push({ approval: used, wasApproved: true });
          return used.id;
        });
        return { ok: true, approvalIds, result: work(approvalIds) };
      });
    },

    /** How the work ended for which an approval was used. Counts once. */
    finish(approvalId: string, outcome: ApprovalOutcome): boolean {
      return step(() => {
        const used = store
          .history()
          .find(({ id, state }) => id === approvalId && state === 'consumed');
        if (used?.outcome !== null) return false;
        keepOutcome(used, outcome);
        return true;
      });
    },

    /** After a change of permissions, memories or files. */
    recheck: () => {
      quietly();
    },

    /** After a change of a task. */
    followTask(taskId: string): void {
      try {
        if (!store.hasOpen(taskId)) return;
      } catch {
        // The next step finds out.
      }
      quietly();
    },

    /**
     * For the emergency pause and signing out. Agents have to ask again. Never
     * throws. If it can't be saved, nothing can be used until it is. Returns
     * how many, or undefined if it isn't saved.
     */
    withdrawAll(reason: WithdrawalReason): number | undefined {
      ending = reason;
      return quietly();
    },

    /**
     * Only once this is certainly the only backend. Returns how many have ended
     * with the last one, or undefined if that could not be saved.
     */
    start(): number | undefined {
      const ended = quietly();
      clean();
      daily = setInterval(() => {
        if (
          cleanedAt === undefined ||
          Math.abs(now() - cleanedAt) >= 24 * HOUR
        ) {
          clean();
        }
      }, HOUR);
      daily.unref();
      return ended;
    },
    stop(): void {
      isStopped = true;
      clearTimeout(timer);
      clearInterval(daily);
    },
  };
}

export type Approvals = ReturnType<typeof createApprovals>;
