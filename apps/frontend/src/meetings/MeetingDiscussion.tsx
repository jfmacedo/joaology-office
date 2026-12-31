import type { Contribution, Remark } from '@office/shared';
import { AnswerText } from '../chat/AnswerText.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { nameOf } from './meetingText.ts';

interface MeetingDiscussionProps {
  contributions: readonly Contribution[];
  remarks: readonly Remark[];
  /** Whom the CEO can still ask about a remark. Missing if nobody. */
  participants?: readonly string[] | undefined;
  busy: boolean;
  onAsk: (remarkId: string, agentId: string) => void;
}

/** Everything that was said, by the employees and by the CEO, in its order. */
export function MeetingDiscussion({
  contributions,
  remarks,
  participants = [],
  busy,
  onAsk,
}: MeetingDiscussionProps) {
  const { t, locale, format } = useI18n();
  const said = [
    ...contributions.map((one) => ({ ...one, remark: undefined })),
    ...remarks.map((remark) => ({
      number: remark.number,
      at: remark.at,
      text: remark.text,
      remark,
    })),
  ].toSorted((one, other) => one.number - other.number);
  const simulated = contributions.some((one) => one.simulated);
  return (
    <section>
      <h3>{t.meetings.discussion}</h3>
      <ol className="plan-parts">
        {said.map((one) => {
          const { number, at, text, remark } = one;
          const others = remark
            ? participants.filter(
                (id) => !remark.asked.some(({ agentId }) => agentId === id),
              )
            : [];
          return (
            <li key={number} data-by={remark && 'ceo'}>
              <p>
                <strong>
                  {format.number(number)}.{' '}
                  {remark
                    ? t.meetings.youTo(
                        remark.to === null
                          ? t.meetings.toEveryone
                          : nameOf(remark.to, locale),
                      )
                    : nameOf(one.agentId, locale)}
                </strong>{' '}
                <time
                  className="secondary"
                  dateTime={new Date(at).toISOString()}
                >
                  {format.shortDateTime(new Date(at))}
                </time>
              </p>
              {remark ? (
                <p className="task-text">{text}</p>
              ) : (
                <>
                  {one.answers !== undefined && (
                    <p className="secondary">
                      {t.meetings.answersTo(format.number(one.answers))}
                    </p>
                  )}
                  <AnswerText text={text} />
                  {one.shortened && (
                    <p className="secondary">{t.tasks.plan.shortened}</p>
                  )}
                  {one.condensed && (
                    <p className="secondary">{t.meetings.condensed}</p>
                  )}
                </>
              )}
              {remark?.asked
                .filter(({ state }) => state !== 'answered')
                .map(({ agentId, state }) => (
                  <p key={agentId} className="secondary">
                    {state === 'open'
                      ? t.meetings.answerOpen(nameOf(agentId, locale))
                      : t.meetings.answerSkipped(nameOf(agentId, locale))}
                  </p>
                ))}
              {remark && others.length > 0 && (
                <details>
                  <summary>{t.meetings.askAnother}</summary>
                  <div className="meeting-notice-actions">
                    {others.map((id) => (
                      <button
                        key={id}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          onAsk(remark.id, id);
                        }}
                      >
                        {nameOf(id, locale)}
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ol>
      <p className="secondary">
        {simulated && `${t.chat.simulated}. `}
        {t.chat.disclaimer}
      </p>
    </section>
  );
}
