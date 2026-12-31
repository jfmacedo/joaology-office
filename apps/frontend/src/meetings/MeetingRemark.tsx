import { canRemark, type Meeting, type MeetingLimits } from '@office/shared';
import { use, useId, useState } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useControl } from '../live/liveStore.ts';
import { sendRemark, type MeetingFailure } from '../services/meetings.ts';
import { meetingStore } from './meetingStore.ts';
import { nameOf } from './meetingText.ts';

interface MeetingRemarkProps {
  meeting: Meeting;
  limits: MeetingLimits;
}

/** What the CEO says to everyone, or asks one of them. */
export function MeetingRemark({ meeting, limits }: MeetingRemarkProps) {
  const { t, locale, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const paused = useControl()?.paused === true;
  const help = useId();
  /** The same until it has arrived, so that it is never saved twice. */
  const [id, setId] = useState(() => crypto.randomUUID());
  const [to, setTo] = useState('');
  const [text, setText] = useState('');
  const [wanted, setWanted] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<MeetingFailure>();
  const { mostRemarks, mostAnswers, longestRemark } = limits;
  const answersLeft = Math.max(0, mostAnswers - meeting.answers);
  const answer = wanted && answersLeft > 0;
  if (!canRemark(meeting, limits)) {
    return <p className="secondary">{t.meetings.noRemarksLeft}</p>;
  }

  const send = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    const result = await sendRemark(
      meeting.id,
      { id, to: to || null, text, answer },
      csrfToken,
    );
    setBusy(false);
    if (typeof result === 'string') {
      setFailure(result);
      if (result === 'signed_out') await refresh();
      return;
    }
    setFailure(undefined);
    setText('');
    setId(crypto.randomUUID());
    meetingStore.apply(result);
  };

  return (
    <form
      className="task-form meeting-remark"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <label>
        {t.meetings.remarkTo}
        <select
          value={to}
          disabled={busy}
          onChange={({ target }) => {
            setTo(target.value);
          }}
        >
          <option value="">{t.meetings.everyone}</option>
          {meeting.participants.map((one) => (
            <option key={one} value={one}>
              {nameOf(one, locale)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t.meetings.remark}
        <textarea
          rows={2}
          maxLength={longestRemark}
          // Changing it while it is sent would lose the change.
          readOnly={busy}
          value={text}
          aria-describedby={help}
          onChange={({ target }) => {
            setText(target.value);
          }}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={answer}
          disabled={busy || answersLeft === 0}
          onChange={({ target }) => {
            setWanted(target.checked);
          }}
        />
        {t.meetings.wantAnswer}
      </label>
      <p id={help} className="secondary">
        {t.meetings.remarksLeft(
          format.number(mostRemarks - meeting.remarks),
          format.number(answersLeft),
        )}
      </p>
      <div role="alert" className="problem">
        {failure && t.meetings.failures[failure]}
      </div>
      <button type="submit" disabled={busy || paused || !text.trim()}>
        {t.meetings.sendRemark}
      </button>
    </form>
  );
}
