import { ShowOlder } from '../app/ShowOlder.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { MeetingDetail } from '../meetings/MeetingDetail.tsx';
import { MeetingForm } from '../meetings/MeetingForm.tsx';
import { MeetingState } from '../meetings/MeetingState.tsx';
import {
  inOrder,
  meetingStore,
  useMeetingState,
} from '../meetings/meetingStore.ts';
import { namesOf } from '../meetings/meetingText.ts';

const close = () => {
  meetingStore.show();
};

/** Every meeting, and what the CEO can do with it. */
export function MeetingsPage() {
  const { t, locale, format } = useI18n();
  const { meetings, older, limits, current, view } = useMeetingState();
  const { dialog } = view;
  const shown =
    dialog && dialog.kind !== 'new' ? meetings?.get(dialog.id) : undefined;
  const notice = !current
    ? ([t.tasks.unknownTitle, t.tasks.unknownText] as const)
    : meetings?.size === 0 &&
      ([t.meetings.noneTitle, t.meetings.noneText] as const);
  return (
    <div className="page-content">
      {notice && (
        <div className="demo-notice" role="note">
          <p>
            <strong>{notice[0]}</strong> {notice[1]}
          </p>
        </div>
      )}
      <div className="task-controls">
        <button
          type="button"
          disabled={!limits}
          onClick={() => {
            meetingStore.show({ kind: 'new' });
          }}
        >
          {t.meetings.create}
        </button>
      </div>
      <ul className="conversation-list" aria-label={t.navigation.meetings}>
        {inOrder(meetings).map((meeting) => (
          <li key={meeting.id}>
            <button
              type="button"
              onClick={() => {
                meetingStore.show({ kind: 'meeting', id: meeting.id });
              }}
            >
              <span className="meeting-entry">
                <strong>{meeting.title}</strong>
                <span className="secondary">
                  {namesOf(meeting, locale)} ·{' '}
                  <time dateTime={new Date(meeting.createdAt).toISOString()}>
                    {format.shortDateTime(new Date(meeting.createdAt))}
                  </time>
                </span>
              </span>
              {meeting.proposal && meeting.state === 'draft' && (
                <span className="secondary">{t.meetings.proposal}</span>
              )}
              <MeetingState state={meeting.state} />
            </button>
          </li>
        ))}
      </ul>
      {older !== undefined && (
        <ShowOlder
          label={t.meetings.showOlder}
          load={() => meetingStore.loadOlder()}
        />
      )}
      {dialog?.kind === 'new' && limits && (
        <MeetingForm agentId={dialog.agentId} limits={limits} onClose={close} />
      )}
      {dialog?.kind === 'meeting' && shown && (
        <MeetingDetail
          key={shown.id}
          meeting={shown}
          onEdit={() => {
            meetingStore.show({ kind: 'edit', id: shown.id });
          }}
          onClose={close}
        />
      )}
      {dialog?.kind === 'edit' && shown && limits && (
        <MeetingForm
          key={shown.id}
          meeting={shown}
          limits={limits}
          onClose={close}
        />
      )}
    </div>
  );
}
