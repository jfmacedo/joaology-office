import {
  CSRF_HEADER,
  isApiError,
  isTask,
  isTaskDetails,
  isTaskList,
  TASKS_PATH,
  type NewTask,
  type Task,
  type TaskChange,
  type TaskDetails,
} from '@office/shared';

/** `outdated`: it changed meanwhile, for example in another window. */
export type TaskFailure =
  'signed_out' | 'unreachable' | 'outdated' | 'paused' | 'too_many';

async function failureOf(response: Response): Promise<TaskFailure> {
  const { status } = response;
  // 403 means that the page belongs to an older session.
  if (status === 401 || status === 403) return 'signed_out';
  if (status === 423) return 'paused';
  if (status !== 409) return 'unreachable';
  const body: unknown = await response.json();
  return isApiError(body) && body.error === 'too_many_tasks'
    ? 'too_many'
    : 'outdated';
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

export async function loadTasks(): Promise<readonly Task[] | TaskFailure> {
  const answer = await ask('', isTaskList);
  return typeof answer === 'string' ? answer : answer.tasks;
}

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
