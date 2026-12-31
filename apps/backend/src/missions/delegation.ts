import type { Delegates, PlanPart, Task } from '@office/shared';
import type { Roster } from '../agents/roster.ts';
import type { Gateway } from '../security/gateway.ts';
import type { DelegationRules } from './rules.ts';

/** Somebody who divides a task, or has done so above it. */
export type Coordinator = Pick<Task, 'id' | 'assigneeId'>;

interface DelegationOptions {
  roster: Pick<Roster, 'all' | 'find'>;
  gateway: Gateway;
  rules: DelegationRules;
}

type Work = Pick<PlanPart, 'assigneeId' | 'title' | 'description'>;

/** Only for asking whom somebody may choose. It is never saved. */
const ANY_WORK = { title: 'Part', description: '' };

/**
 * Who may give parts of a task to whom. It knows nobody by name or ID: the
 * permission `task.create` for a department decides, through the gateway and
 * as it is stored at this moment.
 */
export function createDelegation({
  roster,
  gateway,
  rules,
}: DelegationOptions) {
  /**
   * Everyone in the line must be allowed to give this work, so a part of a
   * part never reaches further than the task it came from. A permission that
   * asks for approval doesn't count, because approvals can't be used yet.
   */
  function isAllowed(line: readonly Coordinator[], work: Work): boolean {
    const { assigneeId, title, description } = work;
    const assignee = roster.find(assigneeId);
    if (!assignee || line.length === 0) return false;
    const { departmentId } = assignee;
    const proposal = JSON.stringify({
      tool: 'task.create',
      parameters: { departmentId, assigneeId, title, description },
    });
    return line.every(
      ({ id, assigneeId: agentId }) =>
        gateway.decide({ agentId, taskId: id }, proposal).outcome === 'allowed',
    );
  }

  /** Everyone who could get a part, also the coordinator. */
  const candidates = (line: readonly Coordinator[]) =>
    roster
      .all()
      .filter(({ id }) => isAllowed(line, { ...ANY_WORK, assigneeId: id }));

  return {
    rules,
    isAllowed,

    /**
     * Whether everyone in the line may give work to this employee now. The
     * words don't matter, because the CEO may have changed them.
     */
    canGive: (line: readonly Coordinator[], assigneeId: string) =>
      isAllowed(line, { ...ANY_WORK, assigneeId }),

    candidates,

    /** Planning needs somebody else, and room for another level. */
    canCoordinate: (line: readonly Coordinator[], depth: number) =>
      depth < rules.mostDepth &&
      candidates(line).some(({ id }) => id !== line[0]?.assigneeId),

    /** For the interface. Every plan is checked again. */
    delegates: (): Delegates[] =>
      roster
        .all()
        .map(({ id }) => ({
          agentId: id,
          to: candidates([{ id: 'none', assigneeId: id }]).map((one) => one.id),
        }))
        .filter(({ agentId, to }) => to.some((id) => id !== agentId)),
  };
}

export type Delegation = ReturnType<typeof createDelegation>;
