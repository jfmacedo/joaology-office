import {
  LONGEST_AGENDA_POINT,
  LONGEST_MEETING_TITLE,
  LONGEST_PURPOSE,
  turnsFor,
  type Meeting,
  type MeetingLimits,
} from '@office/shared';
import { use, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import { GROUPS } from '../people/roster.ts';
import {
  addMeeting,
  changeMeeting,
  type MeetingFailure,
} from '../services/meetings.ts';
import { useCurrentTasks } from '../tasks/taskStore.ts';
import { meetingStore } from './meetingStore.ts';
import { agendaOf, nameOf, speakingOrder } from './meetingText.ts';

interface MeetingFormProps {
  /** Missing for a new one. */
  meeting?: Meeting | undefined;
  agentId?: string | undefined;
  limits: MeetingLimits;
  onClose: () => void;
}

/** Prepares a meeting, or changes one that has not started. */
export function MeetingForm({
  meeting,
  agentId,
  limits,
  onClose,
}: MeetingFormProps) {
  const { t, locale, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  /** Stays the same when sending again, so that only one is added. */
  const [id] = useState(() => crypto.randomUUID());
  /** What this form is based on, also if the meeting changes meanwhile. */
  const [version] = useState(meeting?.version ?? 0);
  const [content, setContent] = useState(() => {
    const chosen = meeting?.participants ?? (agentId ? [agentId] : []);
    return {
      title: meeting?.title ?? '',
      purpose: meeting?.purpose ?? '',
      agenda: meeting?.agenda.join('\n') ?? '',
      chosen,
      leader: chosen[0] ?? '',
      taskId: meeting?.taskId ?? '',
    };
  });
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<MeetingFailure>();
  // Only those with the CEO's own words can be given to everyone.
  const tasks = (useCurrentTasks() ?? []).filter(
    ({ part, meetingId }) => !part && !meetingId,
  );
  const change = (part: Partial<typeof content>) => {
    setContent((before) => ({ ...before, ...part }));
  };
  const employees = GROUPS[locale]
    .flatMap(({ people }) => people)
    .filter(({ isCeo }) => !isCeo);

  const { chosen } = content;
  const leader = chosen.includes(content.leader)
    ? content.leader
    : (chosen[0] ?? '');
  const agenda = agendaOf(content.agenda);
  const { fewestParticipants, mostParticipants, mostAgendaPoints } = limits;
  const enough =
    chosen.length >= fewestParticipants && chosen.length <= mostParticipants;
  const agendaFits =
    agenda.length > 0 &&
    agenda.length <= mostAgendaPoints &&
    agenda.every((point) => point.length <= LONGEST_AGENDA_POINT);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    const texts = {
      title: content.title,
      purpose: content.purpose,
      agenda,
      participants: speakingOrder(chosen, leader),
      taskId: content.taskId || null,
    };
    const answer = await (meeting
      ? changeMeeting(meeting.id, { ...texts, version }, csrfToken)
      : addMeeting({ ...texts, id, language: locale }, csrfToken));
    setBusy(false);
    if (typeof answer === 'string') {
      setFailure(answer);
      if (answer === 'signed_out') await refresh();
      return;
    }
    meetingStore.apply(answer);
    // Starting is the next step, and belongs to what was just prepared.
    meetingStore.show({ kind: 'meeting', id: answer.id });
  };

  return (
    <Dialog
      title={meeting ? t.meetings.edit : t.meetings.create}
      className="task-dialog"
      onClose={onClose}
    >
      <form
        className="task-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label>
          {t.meetings.topic}
          <input
            type="text"
            name="title"
            required
            pattern=".*\S.*"
            maxLength={LONGEST_MEETING_TITLE}
            value={content.title}
            autoFocus
            onChange={({ target }) => {
              change({ title: target.value });
            }}
          />
        </label>
        <label>
          {t.meetings.purposeOptional}
          <textarea
            name="purpose"
            rows={3}
            maxLength={LONGEST_PURPOSE}
            value={content.purpose}
            onChange={({ target }) => {
              change({ purpose: target.value });
            }}
          />
        </label>
        <label>
          {t.meetings.agenda}
          <textarea
            name="agenda"
            rows={4}
            required
            aria-describedby="agenda-help"
            value={content.agenda}
            onChange={({ target }) => {
              change({ agenda: target.value });
            }}
          />
        </label>
        <p className="secondary" id="agenda-help">
          {t.meetings.agendaHelp(
            format.number(mostAgendaPoints),
            format.number(LONGEST_AGENDA_POINT),
          )}
        </p>
        <fieldset className="meeting-people">
          <legend>{t.meetings.participants}</legend>
          {employees.map(({ id: one, name, role }) => (
            <label key={one} className="task-choice">
              <input
                type="checkbox"
                checked={chosen.includes(one)}
                disabled={
                  !chosen.includes(one) && chosen.length >= mostParticipants
                }
                onChange={({ target }) => {
                  change({
                    chosen: target.checked
                      ? [...chosen, one]
                      : chosen.filter((other) => other !== one),
                  });
                }}
              />
              <span>
                {name} <span className="secondary">{role}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="secondary" role="status">
          {enough
            ? t.meetings.length(format.number(turnsFor(chosen.length, limits)))
            : t.meetings.participantsHelp(
                format.number(fewestParticipants),
                format.number(mostParticipants),
              )}
        </p>
        <div className="task-fields">
          <label>
            {t.meetings.leader}
            <select
              name="leader"
              value={leader}
              disabled={chosen.length === 0}
              onChange={({ target }) => {
                change({ leader: target.value });
              }}
            >
              {chosen.map((one) => (
                <option key={one} value={one}>
                  {nameOf(one, locale)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t.meetings.taskOptional}
            <select
              name="task"
              value={content.taskId}
              onChange={({ target }) => {
                change({ taskId: target.value });
              }}
            >
              <option value="">{t.tasks.none}</option>
              {/* It may not be known now, and must not be lost by saving. */}
              {content.taskId &&
                !tasks.some((task) => task.id === content.taskId) && (
                  <option value={content.taskId}>{t.tasks.unnamed}</option>
                )}
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="secondary">
          {content.taskId ? t.meetings.taskHelp : t.meetings.onlyText}
        </p>
        <div role="alert" className="problem">
          {failure && t.meetings.failures[failure]}
        </div>
        <div className="confirm-actions">
          <button type="button" onClick={onClose}>
            {t.settings.cancel}
          </button>
          <button
            type="submit"
            className="primary"
            disabled={busy || !enough || !agendaFits}
          >
            {t.meetings.prepare}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
