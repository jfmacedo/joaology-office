import {
  canCancelMeeting,
  canFinishMeeting,
  canStartMeeting,
  type Contribution,
  type Meeting,
  type MeetingDetails,
} from '@office/shared';
import { use, useEffect, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { AnswerText } from '../chat/AnswerText.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { useControl, useQueue } from '../live/liveStore.ts';
import {
  addActionTasks,
  cancelMeeting,
  finishMeeting,
  loadMeeting,
  startMeeting,
  stopMeeting,
  type MeetingFailure,
} from '../services/meetings.ts';
import { openTasks, useTaskState } from '../tasks/taskStore.ts';
import { MeetingMinutes } from './MeetingMinutes.tsx';
import { MeetingState } from './MeetingState.tsx';
import { meetingStore } from './meetingStore.ts';
import { meetingProblemText, nameOf } from './meetingText.ts';

function Discussion({ said }: { said: readonly Contribution[] }) {
  const { t, locale, format } = useI18n();
  const simulated = said.some((one) => one.simulated);
  return (
    <section>
      <h3>{t.meetings.discussion}</h3>
      <ol className="plan-parts">
        {said.map(({ number, agentId, text, shortened, at }) => (
          <li key={number}>
            <p>
              <strong>
                {format.number(number)}. {nameOf(agentId, locale)}
              </strong>{' '}
              <time className="secondary" dateTime={new Date(at).toISOString()}>
                {format.shortDateTime(new Date(at))}
              </time>
            </p>
            <AnswerText text={text} />
            {shortened && <p className="secondary">{t.tasks.plan.shortened}</p>}
          </li>
        ))}
      </ol>
      <p className="secondary">
        {simulated && `${t.chat.simulated}. `}
        {t.chat.disclaimer}
      </p>
    </section>
  );
}

interface MeetingDetailProps {
  meeting: Meeting;
  onEdit: () => void;
  onClose: () => void;
}

/** Everything about one meeting, and what the CEO can do with it now. */
export function MeetingDetail({
  meeting,
  onEdit,
  onClose,
}: MeetingDetailProps) {
  const { t, locale, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const paused = useControl()?.paused === true;
  const queue = useQueue();
  const { tasks } = useTaskState();
  const [details, setDetails] = useState<MeetingDetails>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<MeetingFailure>();
  const { id, version, state, title, purpose, agenda, participants } = meeting;
  const { taskId, proposal, closing, turns } = meeting;
  const { contributions = [], minutes } = details ?? {};

  // Again after every change, because somebody may have spoken.
  useEffect(() => {
    let left = false;
    void loadMeeting(id).then((answer) => {
      if (left) return;
      if (typeof answer === 'string') {
        setFailure(answer);
        return;
      }
      setDetails(answer);
      meetingStore.apply(answer.meeting);
    });
    return () => {
      left = true;
    };
  }, [id, version]);

  /** Sends one change, and takes what the backend made of it. */
  const act = async (
    request: Promise<Meeting | MeetingDetails | MeetingFailure | undefined>,
  ) => {
    if (busy) return;
    setBusy(true);
    const answer = await request;
    setBusy(false);
    if (typeof answer === 'string') {
      setFailure(answer);
      if (answer === 'signed_out') await refresh();
      return;
    }
    setFailure(undefined);
    if (!answer) return;
    if ('meeting' in answer) {
      setDetails(answer);
      meetingStore.apply(answer.meeting);
    } else meetingStore.apply(answer);
  };

  const now = queue?.find(({ meetingId }) => meetingId === id);
  const speaker = now && nameOf(now.agentId, locale);
  const progress =
    state !== 'running'
      ? undefined
      : !speaker || now.state === 'waiting'
        ? t.meetings.waitsForAi
        : closing
          ? t.meetings.writesMinutes(speaker)
          : t.meetings.speaks(speaker);
  const reason =
    state === 'waiting' ? meetingProblemText(t, meeting.problem) : undefined;
  const canStart = canStartMeeting(meeting);
  return (
    <Dialog title={title} className="task-dialog" onClose={onClose}>
      <div className="task-detail">
        <p className="task-tags" role="status">
          <MeetingState state={state} />
          <span className="secondary">
            {state === 'draft'
              ? t.meetings.length(format.number(turns))
              : t.meetings.progress(
                  format.number(meeting.spoken),
                  format.number(turns),
                )}
          </span>
          {progress && <span>{progress}</span>}
        </p>
        {reason && (
          <p className="chat-note">
            {reason} {t.meetings.kept}
          </p>
        )}
        {proposal && (
          <p className="chat-note">
            {t.meetings.proposedBy(nameOf(proposal.agentId, locale))}{' '}
            {proposal.reason}
          </p>
        )}
        {purpose && <p className="task-text">{purpose}</p>}
        <section>
          <h3>{t.meetings.agenda}</h3>
          <ol className="plan-questions">
            {agenda.map((point, index) => (
              <li key={index}>{point}</li>
            ))}
          </ol>
        </section>
        <section>
          <h3>{t.meetings.participants}</h3>
          <ol className="plan-questions">
            {participants.map((one, index) => (
              <li key={one}>
                {nameOf(one, locale)}{' '}
                {index === 0 && (
                  <span className="secondary">{t.meetings.leads}</span>
                )}
              </li>
            ))}
          </ol>
        </section>
        {taskId !== null && (
          <p>
            {t.meetings.about}{' '}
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
              {tasks?.get(taskId)?.title ?? t.tasks.unnamed}
            </button>
          </p>
        )}
        {contributions.length > 0 && <Discussion said={contributions} />}
        {minutes && (
          <MeetingMinutes
            minutes={minutes}
            busy={busy}
            onAddTasks={(positions) => {
              void act(addActionTasks(id, positions, csrfToken));
            }}
          />
        )}
        <p className="secondary">
          {t.tasks.createdAt}{' '}
          <time dateTime={new Date(meeting.createdAt).toISOString()}>
            {format.shortDateTime(new Date(meeting.createdAt))}
          </time>
        </p>
        {paused && canStart && (
          <p className="secondary">{t.meetings.pausedHelp}</p>
        )}
      </div>
      <div role="alert" className="problem">
        {failure && t.meetings.failures[failure]}
      </div>
      <div className="confirm-actions">
        <button type="button" autoFocus onClick={onClose}>
          {t.tasks.close}
        </button>
        {canCancelMeeting(meeting) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void act(cancelMeeting(id, csrfToken));
            }}
          >
            {proposal && state === 'draft'
              ? t.meetings.decline
              : t.meetings.cancel}
          </button>
        )}
        {state === 'draft' && (
          <button type="button" onClick={onEdit}>
            {t.meetings.edit}
          </button>
        )}
        {state === 'running' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void act(stopMeeting(id, csrfToken));
            }}
          >
            {t.meetings.stop}
          </button>
        )}
        {canFinishMeeting(meeting) && (
          <button
            type="button"
            disabled={busy || paused}
            title={t.meetings.finishHelp}
            onClick={() => {
              void act(finishMeeting(id, csrfToken));
            }}
          >
            {t.meetings.finish}
          </button>
        )}
        {canStart && (
          <button
            type="button"
            className="primary"
            disabled={busy || paused}
            onClick={() => {
              void act(startMeeting(meeting, csrfToken));
            }}
          >
            {state === 'draft'
              ? t.meetings.start
              : closing
                ? t.meetings.minutesAgain
                : t.meetings.goOn}
          </button>
        )}
      </div>
    </Dialog>
  );
}
