import type { Plan, Task } from '@office/shared';
import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import { taskStore, useTaskState } from './taskStore.ts';

const open = (id: string) => {
  taskStore.show({ dialog: { kind: 'task', id } });
};

interface PlanReviewProps {
  plan: Plan;
  /** Something is being sent, or the office is paused. */
  busy: boolean;
  paused: boolean;
  onAccept: (parts: readonly number[]) => void;
  onReject: () => void;
}

/** What an employee suggests. Nothing of it happens before the CEO agrees. */
export function PlanReview({
  plan,
  busy,
  paused,
  onAccept,
  onReject,
}: PlanReviewProps) {
  const { t, locale } = useI18n();
  const [left, setLeft] = useState<ReadonlySet<number>>(new Set());
  const { parts, questions } = plan;
  const chosen = parts
    .map(({ position }) => position)
    .filter((position) => !left.has(position));
  return (
    <section className="plan">
      <h3>{parts.length > 0 ? t.tasks.plan.title : t.tasks.plan.questions}</h3>
      {parts.length > 0 && (
        <>
          <p className="secondary">{t.tasks.plan.help}</p>
          <ol className="plan-parts">
            {parts.map(({ position, assigneeId, title, description }) => (
              <li key={position}>
                <label>
                  <input
                    type="checkbox"
                    checked={!left.has(position)}
                    onChange={({ target }) => {
                      const next = new Set(left);
                      if (target.checked) next.delete(position);
                      else next.add(position);
                      setLeft(next);
                    }}
                  />
                  <strong>
                    {findPerson(assigneeId, locale)?.name ?? assigneeId}:{' '}
                    {title}
                  </strong>
                </label>
                <p className="task-text">{description}</p>
              </li>
            ))}
          </ol>
        </>
      )}
      {questions.length > 0 && (
        <>
          {parts.length > 0 && <h3>{t.tasks.plan.questions}</h3>}
          <ul className="plan-questions">
            {questions.map((question, index) => (
              <li key={index}>{question}</li>
            ))}
          </ul>
          <p className="secondary">{t.tasks.plan.answer}</p>
        </>
      )}
      <p className="secondary">{t.chat.disclaimer}</p>
      <div className="confirm-actions">
        <button type="button" disabled={busy} onClick={onReject}>
          {t.tasks.plan.reject}
        </button>
        {parts.length > 0 && (
          <button
            type="button"
            className="primary"
            disabled={busy || paused || chosen.length === 0}
            onClick={() => {
              onAccept(chosen);
            }}
          >
            {t.tasks.plan.accept}
          </button>
        )}
      </div>
    </section>
  );
}

/** What became of an accepted plan, as it is now. */
export function PartList({ parts }: { parts: readonly Task[] }) {
  const { t, locale } = useI18n();
  const { tasks } = useTaskState();
  return (
    <section className="plan">
      <h3>{t.tasks.plan.parts}</h3>
      <ol className="plan-parts">
        {parts.map((loaded) => {
          const part = tasks?.get(loaded.id) ?? loaded;
          return (
            <li key={part.id}>
              <button
                type="button"
                className="task-title"
                onClick={() => {
                  open(part.id);
                }}
              >
                {findPerson(part.assigneeId, locale)?.name ?? part.assigneeId}:{' '}
                {part.title}
              </button>
              <span className="task-state" data-state={part.state}>
                {t.tasks.states[part.state]}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The way back from a part to the task it belongs to. */
export function PartOf({ parentId }: { parentId: string }) {
  const { t } = useI18n();
  const parent = useTaskState().tasks?.get(parentId);
  if (!parent) return null;
  return (
    <p>
      <button
        type="button"
        className="task-title secondary"
        onClick={() => {
          open(parentId);
        }}
      >
        {t.tasks.plan.partOf(parent.title)}
      </button>
    </p>
  );
}
