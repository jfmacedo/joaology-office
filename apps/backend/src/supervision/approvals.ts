import { randomUUID } from 'node:crypto';
import {
  APPROVAL_MINUTES,
  INITIAL_TEAM,
  type ApprovalDecision,
  type ApprovalEvent,
  type ApprovalRequest,
} from '@office/shared';
import {
  createGateway,
  type Caller,
  type Decision,
  type DenialReason,
} from '../security/gateway.ts';

/** Few enough to read. More are refused. */
const MOST_PENDING = 20;

type Gateway = ReturnType<typeof createGateway>;

export type Proposal =
  | Exclude<Decision, { outcome: 'denied' }>
  | { outcome: 'denied'; reason: DenialReason | 'paused' | 'too_many' };

interface ApprovalsOptions {
  isPaused: () => boolean;
  /** Everything that waits, after every change. */
  onChange: (pending: readonly ApprovalRequest[]) => void;
  onEvent: (request: ApprovalRequest, event: ApprovalEvent) => void;
  gateway?: Gateway;
  now?: () => number;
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

/**
 * Requests that wait for the CEO, in memory only: after a restart nothing is
 * approved. This records decisions. Using one to run an operation comes with
 * the complete mechanism in P19, and until then nothing is carried out.
 */
export function createApprovals({
  isPaused,
  onChange,
  onEvent,
  gateway = createGateway(),
  now = Date.now,
}: ApprovalsOptions) {
  let pending: readonly ApprovalRequest[] = [];
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const settle = (request: ApprovalRequest, event: ApprovalEvent) => {
    clearTimeout(timers.get(request.id));
    timers.delete(request.id);
    pending = pending.filter((one) => one !== request);
    onChange(pending);
    onEvent(request, event);
  };

  /** Also when a timer is late, for example after sleep. */
  const expire = () => {
    for (const request of pending) {
      if (request.expiresAt <= now()) settle(request, 'approval-expired');
    }
  };

  const propose = (
    caller: Caller,
    modelText: string,
    test: boolean,
  ): Proposal => {
    if (isPaused()) return { outcome: 'denied', reason: 'paused' };
    const decision = (test ? TEST_GATEWAY : gateway).decide(caller, modelText);
    if (decision.outcome !== 'approval_required') return decision;
    expire();
    const { digest, operation } = decision;
    // The same request again is still the same question.
    const known = pending.some(
      (one) => one.digest === digest && one.test === test,
    );
    if (known) return decision;
    if (pending.length >= MOST_PENDING) {
      return { outcome: 'denied', reason: 'too_many' };
    }
    const { agentId, tool, scope, parameters } = operation;
    const lifetime = APPROVAL_MINUTES * 60_000;
    const at = now();
    const request: ApprovalRequest = {
      id: randomUUID(),
      agentId,
      tool,
      scope,
      parameters,
      digest,
      at,
      expiresAt: at + lifetime,
      test,
    };
    pending = [...pending, request];
    timers.set(request.id, setTimeout(expire, lifetime).unref());
    onChange(pending);
    onEvent(request, 'approval-requested');
    return decision;
  };

  return {
    pending: () => pending,

    /** What an agent asks for. Only what needs the CEO is kept here. */
    propose: (caller: Caller, modelText: string) =>
      propose(caller, modelText, false),

    /** A request that looks real, for trying the controls. */
    proposeTest: () => propose(TEST_CALLER, TEST_PROPOSAL, true),

    /** Works once, and only for the exact details that the CEO has seen. */
    decide(id: string, digest: string, decision: ApprovalDecision): boolean {
      expire();
      const request = pending.find((one) => one.id === id);
      if (!request || request.digest !== digest || isPaused()) return false;
      settle(
        request,
        decision === 'approve' ? 'approval-approved' : 'approval-denied',
      );
      return true;
    },

    /** For the emergency pause and signing out. Agents have to ask again. */
    cancelAll() {
      for (const request of pending) settle(request, 'approval-cancelled');
    },
  };
}

export type Approvals = ReturnType<typeof createApprovals>;
