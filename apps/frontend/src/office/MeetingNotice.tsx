import type { AgentStatus } from '@office/shared';
import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { useAgentStates, useQueue } from '../live/liveStore.ts';
import { MeetingRemark } from '../meetings/MeetingRemark.tsx';
import { openMeetings, useMeetingState } from '../meetings/meetingStore.ts';
import { progressOf } from '../meetings/meetingText.ts';
import { freeSeats } from '@office/shared/office/meetingSeats.ts';
import type { StandingPlace } from '@office/shared/office/workstations.ts';

/** The meeting whose participants are in the conference room. */
export const meetingInRoom = (states: readonly AgentStatus[] | undefined) =>
  states?.find(({ meeting }) => meeting)?.meeting?.id;

interface MeetingNoticeProps {
  /** Whether the CEO is on a chair, or on the way to it. */
  seated: boolean;
  /** Without a chair, the CEO gets up. */
  onSeat: (seat: StandingPlace | undefined) => void;
}

/** What happens in the conference room, and what the CEO can do there. */
export function MeetingNotice({ seated, onSeat }: MeetingNoticeProps) {
  const { t, locale } = useI18n();
  const id = meetingInRoom(useAgentStates());
  const queue = useQueue();
  const { meetings, limits } = useMeetingState();
  const [speaking, setSpeaking] = useState(false);
  const meeting = id === undefined ? undefined : meetings?.get(id);
  const [seat] = freeSeats(meeting?.participants.length ?? 0);
  const attends = meeting?.ceoMode === 'attend' && !meeting.closing;
  return (
    <div className="meeting-notice" data-empty={!meeting && !seated}>
      <p role="status">
        {meeting && (
          <>
            <strong>{meeting.title}</strong>{' '}
            {progressOf(t, locale, meeting, queue) ??
              t.meetings.states[meeting.state]}
          </>
        )}
      </p>
      {(meeting ?? seated) && (
        <div className="meeting-notice-actions">
          {meeting && (
            <button
              type="button"
              onClick={() => {
                openMeetings({ kind: 'meeting', id: meeting.id });
              }}
            >
              {t.meetings.open}
            </button>
          )}
          {(seated || seat) && (
            <button
              type="button"
              onClick={() => {
                onSeat(seated ? undefined : seat);
              }}
            >
              {seated ? t.meetings.standUp : t.meetings.sit}
            </button>
          )}
          {meeting && attends && limits && (
            <button
              type="button"
              aria-expanded={speaking}
              onClick={() => {
                setSpeaking(!speaking);
              }}
            >
              {t.meetings.say}
            </button>
          )}
        </div>
      )}
      {meeting && attends && limits && speaking && (
        <MeetingRemark key={meeting.id} meeting={meeting} limits={limits} />
      )}
    </div>
  );
}
