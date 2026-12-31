import type { MinuteEntry, Minutes } from '@office/shared';
import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { openTasks } from '../tasks/taskStore.ts';
import { nameOf } from './meetingText.ts';

function Entries({
  title,
  entries,
}: {
  title: string;
  entries: readonly MinuteEntry[];
}) {
  const { t, format } = useI18n();
  return entries.length > 0 ? (
    <>
      <h4>{title}</h4>
      <ul className="plan-questions">
        {entries.map(({ text, from }, index) => (
          <li key={index}>
            {text}{' '}
            <span className="secondary">
              {t.meetings.from(from.map(format.number).join(', '))}
            </span>
          </li>
        ))}
      </ul>
    </>
  ) : null;
}

interface MeetingMinutesProps {
  minutes: Minutes;
  /** Something is being sent. */
  busy: boolean;
  onAddTasks: (positions: readonly number[]) => void;
}

/** What the leader has written. An action item is only a suggestion. */
export function MeetingMinutes({
  minutes,
  busy,
  onAddTasks,
}: MeetingMinutesProps) {
  const { t, locale, format } = useI18n();
  const { summary, decisions, questions, actions, model, simulated } = minutes;
  /** None at first, so that every task is the CEO's own choice. */
  const [chosen, setChosen] = useState<ReadonlySet<number>>(() => new Set());
  const open = actions.filter(({ taskId }) => taskId === undefined);
  const wanted = open
    .map(({ position }) => position)
    .filter((position) => chosen.has(position));
  return (
    <section className="plan">
      <h3>{t.meetings.minutes}</h3>
      <p className="task-text">{summary}</p>
      <Entries title={t.meetings.decisions} entries={decisions} />
      <Entries title={t.meetings.questions} entries={questions} />
      <h4>{t.meetings.actions}</h4>
      {actions.length === 0 ? (
        <p className="secondary">{t.meetings.noActions}</p>
      ) : (
        <p className="secondary">{t.meetings.actionsHelp}</p>
      )}
      {actions.length > 0 && (
        <ol className="plan-parts">
          {actions.map(
            ({ position, assigneeId, title, description, from, taskId }) => {
              const heading = (
                <strong>
                  {nameOf(assigneeId, locale)}: {title}
                </strong>
              );
              return (
                <li key={position}>
                  {taskId === undefined ? (
                    <label>
                      <input
                        type="checkbox"
                        checked={chosen.has(position)}
                        onChange={({ target }) => {
                          const next = new Set(chosen);
                          if (target.checked) next.add(position);
                          else next.delete(position);
                          setChosen(next);
                        }}
                      />
                      {heading}
                    </label>
                  ) : (
                    heading
                  )}
                  <p className="task-text">{description}</p>
                  <p className="secondary">
                    {t.meetings.from(from.map(format.number).join(', '))}
                  </p>
                  {taskId !== undefined && (
                    <button
                      type="button"
                      className="task-title"
                      onClick={() => {
                        openTasks({
                          assigneeId: '',
                          dialog: { kind: 'task', id: taskId },
                        });
                      }}
                    >
                      {t.meetings.openTask}
                    </button>
                  )}
                </li>
              );
            },
          )}
        </ol>
      )}
      <p className="secondary">
        {t.tasks.writtenBy(model)} {simulated && `${t.chat.simulated}. `}
        {t.chat.disclaimer}
      </p>
      {open.length > 0 && (
        <div className="confirm-actions">
          <button
            type="button"
            className="primary"
            disabled={busy || wanted.length === 0}
            onClick={() => {
              onAddTasks(wanted);
            }}
          >
            {t.meetings.addTasks}
          </button>
        </div>
      )}
    </section>
  );
}
