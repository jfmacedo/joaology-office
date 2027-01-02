import {
  isAiProblem,
  isModelChoice,
  type AiProblem,
  type ModelChoice,
} from './ai.ts';
import type { ChatLanguage } from './chat.ts';
import { isUsedFile, type UsedFile } from './files.ts';
import {
  isAgentMessage,
  isPlan,
  isPlanState,
  type AgentMessage,
  type Plan,
  type PlanState,
} from './missions.ts';

/**
 * `GET` lists the tasks and `POST` adds one. Below it, by the task's ID:
 * `GET` and `PATCH` on the address itself, `POST` on /start, /cancel and /plan.
 */
export const TASKS_PATH = '/api/tasks';

/** The states of the specification, section 8. Their names are translated. */
export const TASK_STATES = [
  'draft',
  'queued',
  'running',
  'waiting_dependency',
  'waiting_input',
  'awaiting_approval',
  'completed',
  'failed',
  'cancelled',
] as const;
export type TaskState = (typeof TASK_STATES)[number];

export const isFinished = (state: TaskState) =>
  state === 'completed' || state === 'failed' || state === 'cancelled';

export const PRIORITIES = ['high', 'medium', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** Characters in the texts of a task. */
export const LONGEST_TITLE = 120;
export const LONGEST_DESCRIPTION = 4_000;

/**
 * Every allowed change of state. Nothing leaves `completed`, and only a
 * running task gets there. A running task goes back to `queued` only when a
 * restart has interrupted it. A task that was planned with the team waits for
 * its parts, and for the CEO when none of them goes on by itself. A part waits
 * in the same way for the other parts whose results it needs. A task with a
 * protected file waits for the approval of the CEO, and then goes back to
 * `queued`.
 */
const TRANSITIONS: Readonly<Record<TaskState, readonly TaskState[]>> = {
  draft: ['queued', 'cancelled'],
  queued: ['running', 'waiting_input', 'awaiting_approval', 'cancelled'],
  running: ['completed', 'failed', 'cancelled', 'waiting_input', 'queued'],
  waiting_dependency: ['queued', 'waiting_input', 'cancelled'],
  waiting_input: ['queued', 'waiting_dependency', 'cancelled'],
  awaiting_approval: ['queued', 'waiting_input', 'cancelled'],
  completed: [],
  failed: ['queued', 'waiting_dependency'],
  cancelled: ['queued', 'waiting_dependency'],
};

export const canBecome = (from: TaskState, to: TaskState) =>
  TRANSITIONS[from].includes(to);

/** Its work is divided among others, so it isn't done a second time. */
const isDivided = ({ plan }: Pick<Task, 'plan'>) => plan === 'accepted';

/** They go on without being started again. */
const GOES_ON: readonly TaskState[] = [
  'queued',
  'running',
  'waiting_dependency',
  'awaiting_approval',
];
export const goesOn = (state: TaskState) => GOES_ON.includes(state);

/** Whether the CEO can start it, also again. */
export const canStart = (task: Pick<Task, 'state' | 'plan'>) =>
  task.state !== 'running' &&
  task.state !== 'waiting_dependency' &&
  task.state !== 'awaiting_approval' &&
  !isDivided(task) &&
  canBecome(task.state, 'queued');
export const canCancel = (state: TaskState) => canBecome(state, 'cancelled');
/** What was worked on must stay what the result belongs to. */
export const canEdit = (task: Pick<Task, 'state' | 'plan'>) =>
  task.state !== 'running' && task.state !== 'completed' && !isDivided(task);

/**
 * Whether the results of a divided task can be combined into its final report
 * now. `partial` needs the CEO's approval, because something is missing. It is
 * also `partial` if a part is itself based on less than everything.
 */
export function combinationOf(
  task: Pick<Task, 'state' | 'plan'>,
  parts: readonly Pick<Task, 'state' | 'partial'>[],
): 'complete' | 'partial' | undefined {
  const { state } = task;
  if (
    !isDivided(task) ||
    (state !== 'waiting_input' && state !== 'failed' && state !== 'cancelled')
  ) {
    return undefined;
  }
  if (parts.some((part) => goesOn(part.state))) return undefined;
  if (!parts.some((part) => part.state === 'completed')) return undefined;
  return parts.every((part) => part.state === 'completed' && !part.partial)
    ? 'complete'
    : 'partial';
}

/**
 * Whether the final report above this part is being written or finished. Then
 * the parts stay as they are, because the report says what it is based on.
 */
export function isClosed(
  task: Pick<Task, 'part'>,
  find: (id: string) => Pick<Task, 'state' | 'part'> | undefined,
): boolean {
  let at = task.part && find(task.part.parentId);
  // The limit is only for damaged data that goes in a circle.
  for (let level = 0; at && level < 10; level++) {
    if (
      at.state === 'queued' ||
      at.state === 'running' ||
      at.state === 'completed'
    ) {
      return true;
    }
    at = at.part && find(at.part.parentId);
  }
  return false;
}

/**
 * Why a task has stopped or waits. `cut_off` reached the length limit, and
 * `interrupted` was running when the backend ended. With `invalid_plan` the
 * model has suggested something that can't be used. The others are for parts:
 * one that they need has stopped (`dependency`), nobody may give this employee
 * the work any more (`not_allowed`), or a needed result can't be given: a memory
 * behind it was deleted or taken away from this employee (`memory_revoked`), it
 * looks like a secret (`not_shared`), or it is damaged (`unreadable`). A file
 * behind it was deleted or is not for this employee (`file_revoked`), or
 * nothing in it can be used (`file_unusable`). The CEO has not allowed it to read
 * a protected file (`approval_denied`), or the request has expired or ended by
 * signing out (`approval_ended`).
 */
export type TaskProblem =
  | AiProblem
  | 'cut_off'
  | 'interrupted'
  | 'invalid_plan'
  | 'dependency'
  | 'not_allowed'
  | 'memory_revoked'
  | 'not_shared'
  | 'unreadable'
  | 'file_revoked'
  | 'file_unusable'
  | 'approval_denied'
  | 'approval_ended';

export const isTaskProblem = (value: unknown): value is TaskProblem =>
  value === 'cut_off' ||
  value === 'interrupted' ||
  value === 'invalid_plan' ||
  value === 'dependency' ||
  value === 'not_allowed' ||
  value === 'memory_revoked' ||
  value === 'not_shared' ||
  value === 'unreadable' ||
  value === 'file_revoked' ||
  value === 'file_unusable' ||
  value === 'approval_denied' ||
  value === 'approval_ended' ||
  isAiProblem(value);

/** Below a task: `POST` combines its results into the final report. */
export const REPORT_PATH = '/report';

/**
 * What the CEO has seen. `partial` agrees that something is missing, and
 * `without` names the finished parts whose texts can't be used. `cancels` names
 * every part that is still open, on all levels, because it ends with the report.
 */
export interface ReportRequest {
  version: number;
  partial: boolean;
  without: readonly string[];
  cancels: readonly string[];
}

/** A finished part whose text must not go into the final report. */
export interface LeftOut {
  taskId: string;
  problem: TaskProblem;
}

/** What the CEO decides about a task. */
export interface TaskContent {
  title: string;
  /** Can be empty. */
  description: string;
  assigneeId: string;
  priority: Priority;
  /** Milliseconds since 1970, so it is the same moment in every time zone. */
  dueAt: number | null;
  /** The employee first suggests how to divide it among the team. */
  coordinate?: boolean;
  /**
   * Comes before every other choice, for all attempts at this task. Missing or
   * null if the usual one counts. Its parts have none of their own at first.
   */
  model?: ModelChoice | null;
  /**
   * Files that the employee reads for it, in this order. Null stands for one
   * that was deleted. Such a task can't be divided among the team.
   */
  files?: readonly (string | null)[];
}

/** `id` comes from the page, so that sending it twice adds one task. */
export interface NewTask extends TaskContent {
  id: string;
  /** For the answer, if the text of the task doesn't show another one. */
  language: ChatLanguage;
  /** Otherwise it is saved as a draft. */
  start: boolean;
}

/** `version` is the one that the CEO has seen. */
export type TaskChange = { version: number } & Partial<TaskContent>;

export interface Task extends TaskContent {
  id: string;
  state: TaskState;
  /** Counts the changes. The higher one is newer. */
  version: number;
  problem?: TaskProblem;
  /** What became of the latest plan. */
  plan?: PlanState;
  /** Completed, but its final report is based on less than all parts. */
  partial?: boolean;
  /** Only for a part of another task, whose words come from a model. */
  part?: {
    parentId: string;
    /** The task of the CEO with which all of it began. */
    missionId: string;
    /** 1 for a part of that task, 2 for a part of a part. */
    depth: number;
    /** The parts of the same plan that must be completed first. */
    needs?: readonly string[];
  };
  /** Made of an action item of this meeting, whose words come from a model. */
  meetingId?: string;
  createdAt: number;
  updatedAt: number;
}

export const EXECUTION_STATES = [
  'running',
  'completed',
  'failed',
  'cancelled',
  'interrupted',
] as const;
export type ExecutionState = (typeof EXECUTION_STATES)[number];

/** What an attempt was for: the result, a plan, or a final report. */
export const EXECUTION_KINDS = ['text', 'plan', 'report'] as const;
export type ExecutionKind = (typeof EXECUTION_KINDS)[number];

/**
 * A part as it was when the final report was started. The backend writes this
 * down, so it is true whatever the model says about it.
 */
export interface ReportPart {
  taskId: string;
  /** Who wrote it, or had to. */
  agentId: string;
  title: string;
  state: TaskState;
  /** Its text went into the report. */
  used: boolean;
  /** Its text is itself based on less than everything. */
  partial?: boolean;
  /** Why it had stopped, or why a finished text was left out. */
  problem?: TaskProblem;
}

export interface Report {
  /** Something is missing, and the CEO has agreed to that. */
  partial: boolean;
  approvedAt?: number;
  parts: readonly ReportPart[];
}

/** One attempt. Every one is kept. */
export interface TaskExecution {
  attempt: number;
  /** Who worked on it, also if the task belongs to somebody else now. */
  agentId: string;
  state: ExecutionState;
  startedAt: number;
  endedAt?: number;
  problem?: TaskProblem;
  /** Untrusted text of a model. Not complete unless the state says so. */
  result?: string;
  /**
   * Which one was chosen, also if the attempt has failed. Both are missing if
   * none could be chosen. Before version 17 only finished texts had a model.
   */
  provider?: string;
  model?: string;
  /** Invented by the mock for tests. Must always be labelled. */
  simulated?: boolean;
  /** Missing for an ordinary result. */
  kind?: ExecutionKind;
  /** What a final report is based on. */
  report?: Report;
  /** Every file whose words can be in it, also through colleagues. */
  files?: readonly UsedFile[];
}

export interface TaskDetails {
  task: Task;
  /** The newest first. */
  executions: readonly TaskExecution[];
  plan?: Plan;
  /** The tasks that came from its accepted plan. */
  parts?: readonly Task[];
  /** Finished parts that a final report would have to do without now. */
  leftOut?: readonly LeftOut[];
  /** Parts on all levels that a final report would cancel now. */
  unfinished?: readonly Task[];
  /** What colleagues have contributed to the latest attempt. */
  messages?: readonly AgentMessage[];
}

export const isOverdue = (
  { dueAt, state }: Pick<Task, 'dueAt' | 'state'>,
  now: number,
) =>
  dueAt !== null &&
  dueAt < now &&
  state !== 'completed' &&
  state !== 'cancelled';

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null;
}

/** Validates untrusted data before it is used. */
export function isTask(value: unknown): value is Task {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    typeof value.assigneeId === 'string' &&
    PRIORITIES.some((one) => one === value.priority) &&
    (value.dueAt === null || typeof value.dueAt === 'number') &&
    isState(value.state) &&
    typeof value.version === 'number' &&
    (value.problem === undefined || isTaskProblem(value.problem)) &&
    isOptional(value.coordinate, 'boolean') &&
    (value.model === undefined ||
      value.model === null ||
      isModelChoice(value.model)) &&
    (value.files === undefined ||
      (Array.isArray(value.files) &&
        value.files.every((one) => one === null || typeof one === 'string'))) &&
    (value.plan === undefined || isPlanState(value.plan)) &&
    isOptional(value.partial, 'boolean') &&
    (value.part === undefined ||
      (isObject(value.part) &&
        typeof value.part.parentId === 'string' &&
        typeof value.part.missionId === 'string' &&
        typeof value.part.depth === 'number' &&
        (value.part.needs === undefined ||
          (Array.isArray(value.part.needs) &&
            value.part.needs.every((one) => typeof one === 'string'))))) &&
    isOptional(value.meetingId, 'string') &&
    typeof value.createdAt === 'number' &&
    typeof value.updatedAt === 'number'
  );
}

export interface TaskList {
  tasks: Task[];
  /** Continues with older finished tasks, and is null at the end. */
  next: string | null;
}

export function isTaskList(value: unknown): value is TaskList {
  return (
    isObject(value) &&
    Array.isArray(value.tasks) &&
    value.tasks.every(isTask) &&
    (value.next === null || typeof value.next === 'string')
  );
}

const isOptional = (value: unknown, type: 'string' | 'number' | 'boolean') =>
  value === undefined || typeof value === type;

const isState = (value: unknown): value is TaskState =>
  TASK_STATES.some((one) => one === value);

const isReportPart = (value: unknown): value is ReportPart =>
  isObject(value) &&
  typeof value.taskId === 'string' &&
  typeof value.agentId === 'string' &&
  typeof value.title === 'string' &&
  isState(value.state) &&
  typeof value.used === 'boolean' &&
  isOptional(value.partial, 'boolean') &&
  (value.problem === undefined || isTaskProblem(value.problem));

const isReport = (value: unknown): value is Report =>
  isObject(value) &&
  typeof value.partial === 'boolean' &&
  isOptional(value.approvedAt, 'number') &&
  Array.isArray(value.parts) &&
  value.parts.every(isReportPart);

function isExecution(value: unknown): value is TaskExecution {
  return (
    isObject(value) &&
    typeof value.attempt === 'number' &&
    typeof value.agentId === 'string' &&
    EXECUTION_STATES.some((one) => one === value.state) &&
    typeof value.startedAt === 'number' &&
    isOptional(value.endedAt, 'number') &&
    (value.problem === undefined || isTaskProblem(value.problem)) &&
    isOptional(value.result, 'string') &&
    isOptional(value.provider, 'string') &&
    isOptional(value.model, 'string') &&
    isOptional(value.simulated, 'boolean') &&
    (value.kind === undefined ||
      EXECUTION_KINDS.some((one) => one === value.kind)) &&
    (value.report === undefined || isReport(value.report)) &&
    (value.files === undefined ||
      (Array.isArray(value.files) && value.files.every(isUsedFile)))
  );
}

export function isTaskDetails(value: unknown): value is TaskDetails {
  return (
    isObject(value) &&
    isTask(value.task) &&
    Array.isArray(value.executions) &&
    value.executions.every(isExecution) &&
    (value.plan === undefined || isPlan(value.plan)) &&
    (value.parts === undefined ||
      (Array.isArray(value.parts) && value.parts.every(isTask))) &&
    (value.leftOut === undefined ||
      (Array.isArray(value.leftOut) &&
        value.leftOut.every(
          (one) =>
            isObject(one) &&
            typeof one.taskId === 'string' &&
            isTaskProblem(one.problem),
        ))) &&
    (value.unfinished === undefined ||
      (Array.isArray(value.unfinished) && value.unfinished.every(isTask))) &&
    (value.messages === undefined ||
      (Array.isArray(value.messages) && value.messages.every(isAgentMessage)))
  );
}
