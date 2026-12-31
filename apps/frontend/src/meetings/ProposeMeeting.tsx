import type { ProposalResult, Task } from '@office/shared';
import { use, useEffect, useRef, useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useControl, useQueue, workOf } from '../live/liveStore.ts';
import { proposeMeeting, type MeetingFailure } from '../services/meetings.ts';
import {
  inOrder,
  meetingStore,
  openMeetings,
  useMeetingState,
} from './meetingStore.ts';
import { nameOf } from './meetingText.ts';

/**
 * Asks the employee of a task whether a meeting would help. What comes of it
 * is a draft: the CEO can change it, start it or decline it. Below are the
 * meetings that there are about the task.
 */
export function ProposeMeeting({ task }: { task: Task }) {
  const { t, locale } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const { meetings, proposers } = useMeetingState();
  const work = workOf(useQueue(), task.assigneeId);
  const paused = useControl()?.paused === true;
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<ProposalResult | MeetingFailure>();
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  const about = inOrder(meetings).filter(({ taskId }) => taskId === task.id);
  const from = task.meetingId && meetings?.get(task.meetingId);
  // Only the CEO's own words can lead to a meeting.
  const canAsk =
    !task.part && !task.meetingId && proposers.includes(task.assigneeId);

  const ask = async () => {
    setAsking(true);
    setAnswer(undefined);
    const result = await proposeMeeting(
      { id: crypto.randomUUID(), taskId: task.id, language: locale },
      csrfToken,
    );
    if (typeof result !== 'string' && result.meeting) {
      meetingStore.apply(result.meeting);
    }
    if (!shown.current) return;
    setAsking(false);
    setAnswer(result);
    if (result === 'signed_out') await refresh();
  };

  const text = () => {
    if (asking) return t.meetings.thinking(nameOf(task.assigneeId, locale));
    if (!answer) return undefined;
    if (typeof answer === 'string') return t.meetings.failures[answer];
    const { meeting, reason, problem } = answer;
    if (meeting) return t.meetings.proposed;
    if (problem === 'invalid_proposal') return t.meetings.invalidProposal;
    if (problem) {
      return problem === 'unavailable'
        ? t.queue.unavailable
        : t.chat.problems[problem];
    }
    return `${t.meetings.notNeeded} ${reason ?? ''}`;
  };

  if (!canAsk && !from && about.length === 0) return null;
  const links = [
    ...(from ? [{ meeting: from, label: t.meetings.fromMeeting }] : []),
    ...about.map((meeting) => ({ meeting, label: t.meetings.aboutThis })),
  ];
  return (
    <div className="suggest-memories">
      {canAsk && (
        <button
          type="button"
          disabled={asking || work !== undefined || paused}
          title={t.meetings.askHelp}
          onClick={() => {
            void ask();
          }}
        >
          <Icon name="camera" />
          {t.meetings.ask}
        </button>
      )}
      <span role="status" className="secondary">
        {text()}
      </span>
      {links.map(({ meeting, label }) => (
        <span key={meeting.id}>
          <span className="secondary">{label}</span>{' '}
          <button
            type="button"
            className="task-title"
            onClick={() => {
              openMeetings({ kind: 'meeting', id: meeting.id });
            }}
          >
            {meeting.title}
          </button>
        </span>
      ))}
    </div>
  );
}
