import {
  canAttendMeeting,
  canCancelMeeting,
  canFinishMeeting,
  canStartMeeting,
  type Meeting,
  type MeetingDetails,
} from '@office/shared';
import { use, useEffect, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { DeletionDialog } from '../deletion/DeletionDialog.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { useAgentStates, useControl, useQueue } from '../live/liveStore.ts';
import { SignLabel, signOf } from '../live/WorkStatus.tsx';
import {
  addActionTasks,
  askAnother,
  attendMeeting,
  cancelMeeting,
  finishMeeting,
  loadMeeting,
  skipAnswer,
  startMeeting,
  stopMeeting,
  type MeetingFailure,
} from '../services/meetings.ts';
import { openTasks, useTaskState } from '../tasks/taskStore.ts';
import { MeetingDiscussion } from './MeetingDiscussion.tsx';
import { MeetingMinutes } from './MeetingMinutes.tsx';
import { MeetingRemark } from './MeetingRemark.tsx';
import { MeetingState } from './MeetingState.tsx';
import { meetingStore, useMeetingState } from './meetingStore.ts';
import { meetingProblemText, nameOf, progressOf } from './meetingText.ts';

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
  const states = useAgentStates();
  const { tasks } = useTaskState();
  const { limits } = useMeetingState();
  const [details, setDetails] = useState<MeetingDetails>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<MeetingFailure>();
  const [deleting, setDeleting] = useState(false);
  const { id, version, state, title, purpose, agenda, participants } = meeting;
  const { taskId, proposal, closing, turns } = meeting;
  const { contributions = [], remarks = [], minutes } = details ?? {};
  const attends = meeting.ceoMode === 'attend';
  const yourTurn = meeting.problem === 'your_turn' && state === 'waiting';
  const canAttend = canAttendMeeting(meeting);
  const canAsk =
    attends &&
    canAttend &&
    !paused &&
    limits !== undefined &&
    meeting.answers < limits.mostAnswers;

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

  const progress = progressOf(t, locale, meeting, queue);
  const reason =
    state === 'waiting' ? meetingProblemText(t, meeting.problem) : undefined;
  const canStart = canStartMeeting(meeting);
  if (deleting) {
    return (
      <DeletionDialog
        title={t.deletion.title(title)}
        target={{ type: 'meeting', id }}
        onClose={() => {
          setDeleting(false);
        }}
        onDeleted={onClose}
      />
    );
  }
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
            {reason} {!yourTurn && t.meetings.kept}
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
            {participants.map((one, index) => {
              const status = states?.find(({ agentId }) => agentId === one);
              return (
                <li key={one}>
                  {nameOf(one, locale)}{' '}
                  {index === 0 && (
                    <span className="secondary">{t.meetings.leads}</span>
                  )}{' '}
                  {status?.meeting?.id === id && (
                    <SignLabel sign={signOf(status)} />
                  )}
                </li>
              );
            })}
          </ol>
          {canAttend && (
            <label className="check">
              <input
                type="checkbox"
                checked={attends}
                disabled={busy}
                aria-describedby="attend-help"
                onChange={({ target }) => {
                  const mode = target.checked ? 'attend' : 'observe';
                  void act(attendMeeting(id, mode, csrfToken));
                }}
              />
              {t.meetings.attend}
            </label>
          )}
          {canAttend && (
            <p id="attend-help" className="secondary">
              {attends ? t.meetings.attendHelp : t.meetings.observeHelp}
            </p>
          )}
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
        {contributions.length + remarks.length > 0 && (
          <MeetingDiscussion
            contributions={contributions}
            remarks={remarks}
            participants={canAsk ? participants : undefined}
            busy={busy}
            onAsk={(remarkId, agentId) => {
              void act(askAnother(id, remarkId, agentId, csrfToken));
            }}
          />
        )}
        {attends && canAttend && state !== 'draft' && limits && (
          <section>
            <h3>{t.meetings.say}</h3>
            <MeetingRemark meeting={meeting} limits={limits} />
          </section>
        )}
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
        <button
          type="button"
          onClick={() => {
            setDeleting(true);
          }}
        >
          {t.deletion.open}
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
        {state === 'waiting' && meeting.asked.length > 0 && (
          <button
            type="button"
            disabled={busy || paused}
            onClick={() => {
              void act(skipAnswer(meeting, csrfToken));
            }}
          >
            {t.meetings.skipAnswer}
          </button>
        )}
        {canFinishMeeting(meeting) && (
          <button
            type="button"
            className={yourTurn ? 'primary' : undefined}
            disabled={busy || paused}
            title={t.meetings.finishHelp}
            onClick={() => {
              void act(finishMeeting(id, csrfToken));
            }}
          >
            {yourTurn ? t.meetings.minutesAgain : t.meetings.finish}
          </button>
        )}
        {canStart && !yourTurn && (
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
