import type { Meeting, MeetingProblem, Queue } from '@office/shared';
import type { Messages } from '../i18n/en-GB.ts';
import type { Locale } from '../i18n/locales.ts';
import { findPerson } from '../people/roster.ts';

/** Why a meeting waits, in a sentence. */
export function meetingProblemText(
  { chat, meetings, queue }: Messages,
  problem: MeetingProblem | undefined,
): string | undefined {
  switch (problem) {
    case undefined:
      return undefined;
    case 'unavailable':
      return queue.unavailable;
    case 'cut_off':
    case 'interrupted':
    case 'invalid_minutes':
    case 'not_allowed':
    case 'memory_revoked':
    case 'not_shared':
    case 'unreadable':
    case 'too_long':
    case 'your_turn':
      return meetings.problems[problem];
    default:
      return chat.problems[problem];
  }
}

export const nameOf = (agentId: string, locale: Locale) =>
  findPerson(agentId, locale)?.name ?? agentId;

/** What happens in it right now, or undefined if it doesn't run. */
export function progressOf(
  { meetings }: Messages,
  locale: Locale,
  { id, state, closing, asked }: Meeting,
  queue: Queue | undefined,
): string | undefined {
  if (state !== 'running') return undefined;
  const now = queue?.find(({ meetingId }) => meetingId === id);
  if (!now || now.state === 'waiting') return meetings.waitsForAi;
  const name = nameOf(now.agentId, locale);
  if (closing) return meetings.writesMinutes(name);
  if (now.state === 'reading') return meetings.thinks(name);
  return asked[0]?.agentId === now.agentId
    ? meetings.answersYou(name)
    : meetings.speaks(name);
}

export const namesOf = (
  { participants }: Pick<Meeting, 'participants'>,
  locale: Locale,
) => participants.map((id) => nameOf(id, locale)).join(', ');

/** One point on each line. */
export const agendaOf = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/** The leader first, and the others in the order in which they were chosen. */
export const speakingOrder = (
  chosen: readonly string[],
  leader: string,
): string[] =>
  chosen.includes(leader)
    ? [leader, ...chosen.filter((id) => id !== leader)]
    : [...chosen];
