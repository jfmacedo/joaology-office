import {
  CSRF_HEADER,
  DELEGATES_PATH,
  isApiError,
  isDelegatesList,
  isTask,
  isTaskDetails,
  isTaskList,
  PLAN_PATH,
  REPORT_PATH,
  TASKS_PATH,
  type Delegates,
  type NewTask,
  type PlanAcceptance,
  type ReportRequest,
  type Task,
  type TaskChange,
  type TaskDetails,
  type TaskList,
} from '@office/shared';

/** `outdated`: it changed meanwhile, for example in another window. */
export type TaskFailure =
  | 'signed_out'
  | 'unreachable'
  | 'outdated'
  | 'paused'
  | 'too_many'
  /** The chosen model isn't installed, or its provider doesn't answer. */
  | 'model_unavailable'
  /** The employee can't divide this task, or no longer in this way. */
  | 'not_allowed'
  /** Something that it needs has stopped. */
  | 'blocked'
  /** Something is missing for the final report, and the CEO has to agree. */
  | 'incomplete'
  /** The final report above it is being written or finished. */
  | 'closed'
  /** An attached file is not for this employee, or can't be used. */
  | 'file_refused'
  | 'file_unusable';

async function failureOf(response: Response): Promise<TaskFailure> {
  const { status } = response;
  // 403 means that the page belongs to an older session.
  if (status === 401 || status === 403) return 'signed_out';
  if (status === 423) return 'paused';
  if (status !== 409) return 'unreachable';
  const body: unknown = await response.json();
  if (!isApiError(body)) return 'outdated';
  if (body.error === 'too_many_tasks') return 'too_many';
  if (body.error === 'model_unavailable') return 'model_unavailable';
  if (body.error === 'dependency_open') return 'blocked';
  if (body.error === 'needs_approval') return 'incomplete';
  if (body.error === 'mission_closed') return 'closed';
  if (body.error === 'no_access') return 'file_refused';
  if (body.error === 'file_unusable') return 'file_unusable';
  return body.error === 'not_available' ? 'not_allowed' : 'outdated';
}

/** The answer, checked, or why there is none. */
async function ask<Answer>(
  path: string,
  isAnswer: (value: unknown) => value is Answer,
  init: RequestInit = {},
): Promise<Answer | TaskFailure> {
  try {
    const response = await fetch(TASKS_PATH + path, {
      cache: 'no-store',
      ...init,
    });
    if (!response.ok) return await failureOf(response);
    const body: unknown = await response.json();
    return isAnswer(body) ? body : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

const send = (
  method: 'POST' | 'PATCH',
  path: string,
  body: unknown,
  csrfToken: string,
): Promise<Task | TaskFailure> =>
  ask(path, isTask, {
    method,
    headers: { 'content-type': 'application/json', [CSRF_HEADER]: csrfToken },
    body: JSON.stringify(body),
  });

/** Everything open and the latest finished ones, or those before a task. */
export const loadTasks = (before?: string): Promise<TaskList | TaskFailure> =>
  ask(
    before === undefined ? '' : `?before=${encodeURIComponent(before)}`,
    isTaskList,
  );

/** With every attempt and its result. */
export const loadTask = (id: string): Promise<TaskDetails | TaskFailure> =>
  ask(`/${id}`, isTaskDetails);

export const addTask = (task: NewTask, csrfToken: string) =>
  send('POST', '', task, csrfToken);

export const changeTask = (id: string, change: TaskChange, csrfToken: string) =>
  send('PATCH', `/${id}`, change, csrfToken);

/** Starts exactly what was shown, for the first time or again. */
export const startTask = ({ id, version }: Task, csrfToken: string) =>
  send('POST', `/${id}/start`, { version }, csrfToken);

export const cancelTask = (id: string, csrfToken: string) =>
  send('POST', `/${id}/cancel`, {}, csrfToken);

/** Agrees to exactly the gaps and cancellations that were shown. */
export const combineResults = (
  id: string,
  request: ReportRequest,
  csrfToken: string,
) => send('POST', `/${id}${REPORT_PATH}`, request, csrfToken);

/** Who can plan with whom. Undefined if that isn't known. */
export async function loadDelegates(): Promise<
  readonly Delegates[] | undefined
> {
  const answer = await ask(DELEGATES_PATH, isDelegatesList);
  return typeof answer === 'string' ? undefined : answer.delegates;
}

/** Exactly the parts that were shown and chosen. */
export const acceptPlan = (
  id: string,
  acceptance: PlanAcceptance,
  csrfToken: string,
) => send('POST', `/${id}${PLAN_PATH}/accept`, acceptance, csrfToken);

export const rejectPlan = (id: string, planId: string, csrfToken: string) =>
  send('POST', `/${id}${PLAN_PATH}/reject`, { planId }, csrfToken);
