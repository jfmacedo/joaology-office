import type { LeftOut, Report, ReportPart, Task } from '@office/shared';
import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import { openTask } from './PlanParts.tsx';
import { reportProblemText, taskProblemText } from './TaskParts.tsx';

interface ReportReviewProps {
  task: Task;
  kind: 'complete' | 'partial';
  parts: readonly Task[];
  leftOut: readonly LeftOut[];
  /** Parts on all levels that would be cancelled. */
  unfinished: readonly Task[];
  /** Something is being sent, or the office is paused. */
  busy: boolean;
  paused: boolean;
  onCombine: () => void;
}

/**
 * Lets the CEO ask for the final report. What is missing stands here before
 * the button, because the button is the approval.
 */
export function ReportReview({
  task,
  kind,
  parts,
  leftOut,
  unfinished,
  busy,
  paused,
  onCombine,
}: ReportReviewProps) {
  const { t, locale } = useI18n();
  const [agreed, setAgreed] = useState(false);
  const nameOf = (id: string) => findPerson(id, locale)?.name ?? id;
  const missing = parts.flatMap(({ id, assigneeId, title, state, partial }) => {
    const problem = leftOut.find(({ taskId }) => taskId === id)?.problem;
    const reason = problem
      ? reportProblemText(t, problem)
      : state !== 'completed'
        ? t.tasks.states[state]
        : partial && t.tasks.report.partial;
    return reason
      ? [{ id, reason, text: `${nameOf(assigneeId)}: ${title}` }]
      : [];
  });
  const isEmpty = !parts.some(
    ({ id, state }) =>
      state === 'completed' && !leftOut.some(({ taskId }) => taskId === id),
  );
  return (
    <section className="plan">
      <h3>{t.tasks.report.title}</h3>
      <p>
        {kind === 'complete'
          ? t.tasks.report.ready(nameOf(task.assigneeId))
          : t.tasks.report.gaps}
      </p>
      {missing.length > 0 && (
        <ul className="plan-questions">
          {missing.map(({ id, text, reason }) => (
            <li key={id}>
              {text} ({reason})
            </li>
          ))}
        </ul>
      )}
      {kind === 'partial' && (
        <p className="secondary">{t.tasks.report.gapsHelp}</p>
      )}
      {unfinished.length > 0 && (
        <>
          <h4>{t.tasks.report.cancels}</h4>
          <ul className="plan-questions">
            {unfinished.map(({ id, assigneeId, title, state }) => (
              <li key={id}>
                {nameOf(assigneeId)}: {title} ({t.tasks.states[state]})
              </li>
            ))}
          </ul>
          <label className="task-choice">
            <input
              type="checkbox"
              checked={agreed}
              onChange={({ target }) => {
                setAgreed(target.checked);
              }}
            />
            {t.tasks.report.confirmCancel}
          </label>
        </>
      )}
      <div className="confirm-actions">
        <button
          type="button"
          // Starting a part again is often the better choice.
          className={kind === 'complete' ? 'primary' : undefined}
          disabled={
            busy || paused || isEmpty || (unfinished.length > 0 && !agreed)
          }
          onClick={onCombine}
        >
          {kind === 'complete'
            ? t.tasks.report.write
            : t.tasks.report.writeAnyway}
        </button>
      </div>
    </section>
  );
}

/** Which parts are in a final report, and which are not, as recorded. */
export function ReportBasis({ report }: { report: Report }) {
  const { t, locale } = useI18n();
  const reasonFor = ({ state, problem }: ReportPart) =>
    state === 'completed'
      ? problem && reportProblemText(t, problem)
      : taskProblemText(t, { state, problem });
  return (
    <section className="plan">
      <h3>{t.tasks.report.basis}</h3>
      <p className="secondary">
        {report.partial ? t.tasks.report.basisPartial : t.tasks.report.basisAll}{' '}
        {t.tasks.report.check}
      </p>
      <ol className="plan-parts">
        {report.parts.map((part) => {
          const reason = reasonFor(part);
          return (
            <li key={part.taskId}>
              <button
                type="button"
                className="task-title"
                onClick={() => {
                  openTask(part.taskId);
                }}
              >
                {findPerson(part.agentId, locale)?.name ?? part.agentId}:{' '}
                {part.title}
              </button>
              <span className="task-state" data-state={part.state}>
                {part.used
                  ? part.partial
                    ? t.tasks.report.usedPartial
                    : t.tasks.report.used
                  : `${t.tasks.report.missing}: ${t.tasks.states[part.state]}`}
              </span>
              {!part.used && reason && <p className="chat-note">{reason}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
