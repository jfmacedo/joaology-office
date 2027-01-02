import { isOverdue, type Task, type TaskProblem } from '@office/shared';
import { useEffect, useState } from 'react';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { problemOf } from '../live/WorkStatus.tsx';

/** Why it has stopped or waits, in a sentence. */
export function taskProblemText(
  t: Messages,
  {
    state,
    problem,
    plan,
  }: {
    state: string;
    problem?: TaskProblem | undefined;
    plan?: Task['plan'];
  },
): string | undefined {
  // The state already says it.
  if (!problem || problem === 'cancelled') return undefined;
  // A divided task can't be changed any more, so other advice helps.
  const own = plan === 'accepted' && reportProblemText(t, problem);
  if (own) return own;
  if (problem === 'interrupted') {
    return state === 'queued' || state === 'running'
      ? t.tasks.problems.repeated
      : t.tasks.problems.interrupted;
  }
  if (
    problem === 'paused' ||
    problem === 'cut_off' ||
    problem === 'too_long' ||
    problem === 'invalid_plan' ||
    problem === 'dependency' ||
    problem === 'not_allowed' ||
    problem === 'memory_revoked' ||
    problem === 'not_shared' ||
    problem === 'unreadable' ||
    problem === 'file_revoked' ||
    problem === 'file_unusable' ||
    problem === 'approval_denied' ||
    problem === 'approval_ended'
  ) {
    return t.tasks.problems[problem];
  }
  return problemOf(t, problem);
}

/** Why a final report can't be written, or a finished text isn't in it. */
export function reportProblemText(
  t: Messages,
  problem: TaskProblem,
): string | undefined {
  const texts: Partial<Record<TaskProblem, string>> = t.tasks.report.problems;
  return texts[problem];
}

/** What the CEO has to know or do about a plan or its final report. */
export function planNote(
  t: Messages,
  {
    state,
    plan,
    problem,
    partial,
  }: Pick<Task, 'state' | 'plan' | 'problem' | 'partial'>,
): string | undefined {
  if (state === 'awaiting_approval') return t.tasks.asksApproval;
  if (partial) return t.tasks.report.isPartial;
  if (plan === 'accepted' && (state === 'queued' || state === 'running')) {
    return problem ? undefined : t.tasks.report.isWritten;
  }
  if (state !== 'waiting_input' || problem) return undefined;
  if (plan === 'proposed') return t.tasks.plan.waits;
  if (plan === 'incomplete') return t.tasks.plan.unclear;
  if (plan === 'accepted') return t.tasks.plan.ended;
  return undefined;
}

/** Moves on every half minute, which is exact enough for a deadline. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 30_000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}

/** Nothing for a task without one. */
export function Deadline({
  task,
  now,
}: {
  task: Pick<Task, 'dueAt' | 'state'>;
  now: number;
}) {
  const { t, format } = useI18n();
  if (task.dueAt === null) return null;
  const overdue = isOverdue(task, now);
  return (
    <span className="deadline" data-overdue={overdue}>
      {overdue ? `${t.tasks.overdue}: ` : `${t.tasks.deadline}: `}
      <time dateTime={new Date(task.dueAt).toISOString()}>
        {format.shortDateTime(new Date(task.dueAt))}
      </time>
    </span>
  );
}
