import {
  CSRF_HEADER,
  isApiError,
  isMeeting,
  isMeetingDetails,
  isMeetingList,
  isProposalResult,
  MEETINGS_PATH,
  PROPOSE_PATH,
  type CeoMode,
  type Meeting,
  type MeetingChange,
  type MeetingDetails,
  type MeetingList,
  type NewMeeting,
  type NewRemark,
  type ProposalRequest,
  type ProposalResult,
} from '@office/shared';

/** `outdated`: it changed meanwhile, for example in another window. */
export type MeetingFailure =
  | 'signed_out'
  | 'unreachable'
  | 'outdated'
  | 'paused'
  | 'too_many'
  | 'too_many_tasks'
  /** Another meeting is going on. */
  | 'running'
  | 'not_allowed'
  | 'secret';

const FAILURES: Partial<Record<string, MeetingFailure>> = {
  too_many_meetings: 'too_many',
  too_many_tasks: 'too_many_tasks',
  meeting_running: 'running',
  not_available: 'not_allowed',
  contains_secret: 'secret',
  outdated: 'outdated',
};

async function failureOf(response: Response): Promise<MeetingFailure> {
  const { status } = response;
  // 403 means that the page belongs to an older session.
  if (status === 401 || status === 403) return 'signed_out';
  if (status === 423) return 'paused';
  const body: unknown = await response.json();
  return (isApiError(body) && FAILURES[body.error]) || 'unreachable';
}

/** The answer, checked, or why there is none. */
async function ask<Answer>(
  path: string,
  isAnswer: (value: unknown) => value is Answer,
  init: RequestInit = {},
): Promise<Answer | MeetingFailure> {
  try {
    const response = await fetch(MEETINGS_PATH + path, {
      cache: 'no-store',
      ...init,
    });
    if (!response.ok) return await failureOf(response);
    // Stopping a proposal has nothing to answer.
    const body: unknown =
      response.status === 204 ? undefined : await response.json();
    return isAnswer(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

const sending = (
  method: 'POST' | 'PATCH',
  body: unknown,
  csrfToken: string,
): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
  body: JSON.stringify(body),
});

/** The first page, or the one after an ended meeting. */
export const loadMeetings = (
  before?: string,
): Promise<MeetingList | MeetingFailure> =>
  ask(before ? `?before=${encodeURIComponent(before)}` : '', isMeetingList);

/** With everything that was said, and the minutes. */
export const loadMeeting = (
  id: string,
): Promise<MeetingDetails | MeetingFailure> => ask(`/${id}`, isMeetingDetails);

export const addMeeting = (meeting: NewMeeting, csrfToken: string) =>
  ask('', isMeeting, sending('POST', meeting, csrfToken));

export const changeMeeting = (
  id: string,
  change: MeetingChange,
  csrfToken: string,
) => ask(`/${id}`, isMeeting, sending('PATCH', change, csrfToken));

/** Starts exactly what was shown, or lets it go on. */
export const startMeeting = ({ id, version }: Meeting, csrfToken: string) =>
  ask(`/${id}/start`, isMeeting, sending('POST', { version }, csrfToken));

/** It waits. The minutes can still be written, or it can go on. */
export const stopMeeting = (id: string, csrfToken: string) =>
  ask(
    `/${id}/stop`,
    (value): value is Meeting | undefined =>
      value === undefined || isMeeting(value),
    sending('POST', {}, csrfToken),
  );

export const finishMeeting = (id: string, csrfToken: string) =>
  ask(`/${id}/finish`, isMeeting, sending('POST', {}, csrfToken));

export const cancelMeeting = (id: string, csrfToken: string) =>
  ask(`/${id}/cancel`, isMeeting, sending('POST', {}, csrfToken));

/** Whether the CEO takes part or only observes. */
export const attendMeeting = (id: string, mode: CeoMode, csrfToken: string) =>
  ask(`/${id}/attendance`, isMeeting, sending('POST', { mode }, csrfToken));

export const sendRemark = (id: string, remark: NewRemark, csrfToken: string) =>
  ask(`/${id}/remarks`, isMeeting, sending('POST', remark, csrfToken));

/** One more employee answers the same remark. */
export const askAnother = (
  id: string,
  remarkId: string,
  agentId: string,
  csrfToken: string,
) =>
  ask(
    `/${id}/answers`,
    isMeeting,
    sending('POST', { remarkId, agentId }, csrfToken),
  );

/** The meeting goes on without the answer at which it has stopped. */
export const skipAnswer = ({ id, version }: Meeting, csrfToken: string) =>
  ask(`/${id}/skip`, isMeeting, sending('POST', { version }, csrfToken));

/** Makes a draft of a task of each chosen action item. */
export const addActionTasks = (
  id: string,
  positions: readonly number[],
  csrfToken: string,
) =>
  ask(
    `/${id}/tasks`,
    isMeetingDetails,
    sending('POST', { positions }, csrfToken),
  );

/** Answered when the employee has finished, which can take a minute. */
export const proposeMeeting = (
  request: ProposalRequest,
  csrfToken: string,
): Promise<ProposalResult | MeetingFailure> =>
  ask(PROPOSE_PATH, isProposalResult, sending('POST', request, csrfToken));
