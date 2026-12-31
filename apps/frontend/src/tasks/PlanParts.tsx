import type { AgentMessage, Plan, PlanPart, Task } from '@office/shared';
import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import { taskStore, useTaskState } from './taskStore.ts';
import { taskProblemText } from './TaskParts.tsx';

export const openTask = (id: string) => {
  taskStore.show({ dialog: { kind: 'task', id } });
};

/**
 * The parts that stay after one was ticked or not: never one without what it
 * needs. The backend refuses such a choice too.
 */
export function choose(
  parts: readonly PlanPart[],
  chosen: ReadonlySet<number>,
  position: number,
  isChosen: boolean,
): ReadonlySet<number> {
  const next = new Set(chosen);
  const needsOf = (at: number) =>
    parts.find((one) => one.position === at)?.needs ?? [];
  const visit = (at: number) => {
    if (next.has(at) === isChosen) return;
    if (isChosen) next.add(at);
    else next.delete(at);
    const others = isChosen
      ? needsOf(at)
      : parts
          .filter(({ needs }) => needs?.includes(at))
          .map((one) => one.position);
    for (const other of others) visit(other);
  };
  visit(position);
  return next;
}

/** Which other parts come first, by their titles. */
function Needs({ titles }: { titles: readonly string[] }) {
  const { t } = useI18n();
  return titles.length > 0 ? (
    <p className="secondary">{t.tasks.plan.needs(titles.join(', '))}</p>
  ) : null;
}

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
  const { parts, questions } = plan;
  const [chosen, setChosen] = useState<ReadonlySet<number>>(
    () => new Set(parts.map(({ position }) => position)),
  );
  const isLinked = parts.some(({ needs }) => needs);
  return (
    <section className="plan">
      <h3>{parts.length > 0 ? t.tasks.plan.title : t.tasks.plan.questions}</h3>
      {parts.length > 0 && (
        <>
          <p className="secondary">
            {t.tasks.plan.help} {isLinked && t.tasks.plan.helpLinked}
          </p>
          <ol className="plan-parts">
            {parts.map(
              ({ position, assigneeId, title, description, needs }) => (
                <li key={position}>
                  <label>
                    <input
                      type="checkbox"
                      checked={chosen.has(position)}
                      onChange={({ target }) => {
                        setChosen(
                          choose(parts, chosen, position, target.checked),
                        );
                      }}
                    />
                    <strong>
                      {findPerson(assigneeId, locale)?.name ?? assigneeId}:{' '}
                      {title}
                    </strong>
                  </label>
                  <p className="task-text">{description}</p>
                  <Needs
                    titles={parts
                      .filter((one) => needs?.includes(one.position))
                      .map((one) => one.title)}
                  />
                </li>
              ),
            )}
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
            disabled={busy || paused || chosen.size === 0}
            onClick={() => {
              onAccept([...chosen]);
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
export function PartList({
  parts,
  title,
}: {
  parts: readonly Task[];
  title?: string;
}) {
  const { t, locale } = useI18n();
  const { tasks } = useTaskState();
  return (
    <section className="plan">
      <h3>{title ?? t.tasks.plan.parts}</h3>
      <ol className="plan-parts">
        {parts.map((loaded) => {
          const part = tasks?.get(loaded.id) ?? loaded;
          const reason = taskProblemText(t, part);
          return (
            <li key={part.id}>
              <button
                type="button"
                className="task-title"
                onClick={() => {
                  openTask(part.id);
                }}
              >
                {findPerson(part.assigneeId, locale)?.name ?? part.assigneeId}:{' '}
                {part.title}
              </button>
              <span className="task-state" data-state={part.state}>
                {t.tasks.states[part.state]}
              </span>
              {reason && <p className="chat-note">{reason}</p>}
              <Needs
                titles={parts
                  .filter(({ id }) => part.part?.needs?.includes(id))
                  .map(({ title }) => title)}
              />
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
          openTask(parentId);
        }}
      >
        {t.tasks.plan.partOf(parent.title)}
      </button>
    </p>
  );
}

/** What a part waits for, with the way there. */
export function NeededParts({ ids }: { ids: readonly string[] }) {
  const { t } = useI18n();
  const { tasks } = useTaskState();
  const parts = ids.flatMap((id) => tasks?.get(id) ?? []);
  return parts.length > 0 ? (
    <PartList parts={parts} title={t.tasks.plan.needed} />
  ) : null;
}

/** Exactly what colleagues have contributed to the latest attempt. */
export function Contributions({
  messages,
}: {
  messages: readonly AgentMessage[];
}) {
  const { t, locale } = useI18n();
  return (
    <details>
      <summary>
        {t.tasks.plan.contributions}
        {/* Seen without opening it. */}
        {messages.some(({ shortened }) => shortened) &&
          ` (${t.tasks.plan.incomplete})`}
      </summary>
      <p className="secondary">{t.tasks.plan.contributionsHelp}</p>
      <ol className="plan-parts">
        {messages.map(({ fromTaskId, fromAgentId, text, ...message }) => (
          <li key={fromTaskId}>
            <button
              type="button"
              className="task-title"
              onClick={() => {
                openTask(fromTaskId);
              }}
            >
              {t.tasks.plan.from(
                findPerson(fromAgentId, locale)?.name ?? fromAgentId,
              )}
            </button>
            <p className="task-text">{text}</p>
            {(message.shortened === true || message.simulated === true) && (
              <p className="secondary">
                {message.simulated && `${t.chat.simulated}. `}
                {message.shortened && t.tasks.plan.shortened}
              </p>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
