import { isOverdue, type Task, type TaskProblem } from '@office/shared';
import { useEffect, useState } from 'react';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { problemOf } from '../live/WorkStatus.tsx';

/** Why it has stopped or waits, in a sentence. */
export function taskProblemText(
  t: Messages,
  { state, problem }: { state: string; problem?: TaskProblem | undefined },
): string | undefined {
  // The state already says it.
  if (!problem || problem === 'cancelled') return undefined;
  if (problem === 'interrupted') {
    return state === 'queued' || state === 'running'
      ? t.tasks.problems.repeated
      : t.tasks.problems.interrupted;
  }
  if (problem === 'paused' || problem === 'cut_off' || problem === 'too_long') {
    return t.tasks.problems[problem];
  }
  return problemOf(t, problem);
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
