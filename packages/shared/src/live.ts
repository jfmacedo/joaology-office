import { isAgentStates, type AgentStates } from './agentStates.ts';
import { isAiProblem, type AiProblem } from './ai.ts';
import { isChatEvent, type ChatEvent } from './chat.ts';
import {
  isMeeting,
  isMeetingProblem,
  type Meeting,
  type MeetingProblem,
} from './meetings.ts';
import {
  isApprovalRequest,
  isControl,
  type ApprovalRequest,
  type Control,
} from './supervision.ts';
import { isTask, isTaskProblem, type Task, type TaskProblem } from './tasks.ts';

/**
 * What one employee's request to the AI is doing: in line, waiting for the
 * first word, or receiving text.
 */
export const QUEUE_STATES = ['waiting', 'reading', 'writing'] as const;
export type QueueState = (typeof QUEUE_STATES)[number];

export interface QueueEntry {
  agentId: string;
  state: QueueState;
  /** If it is a task. */
  taskId?: string;
  /** If it is a message in a conversation. */
  conversationId?: string;
  /** The employee looks for something to remember. */
  memory?: true;
  /** The employee speaks in it, writes its minutes, or thinks of proposing it. */
  meetingId?: string;
}

/** In the order in which they run. Every employee is in it once at most. */
export type Queue = readonly QueueEntry[];

/** Cancels every request, waiting or running. Needs a session. */
export const QUEUE_CANCEL_PATH = '/api/queue/cancel';

export const AGENT_EVENTS = [
  'request-queued',
  'request-started',
  'request-answered',
  'request-cancelled',
  'request-failed',
] as const;
export type AgentEvent = (typeof AGENT_EVENTS)[number];

export const TASK_EVENTS = [
  'task-created',
  'task-queued',
  'task-started',
  'task-completed',
  'task-failed',
  'task-cancelled',
  /** Stopped by the emergency pause, and waits for the CEO. */
  'task-held',
  /** A restart interrupted it, and it is in the queue again. */
  'task-recovered',
  /** A restart interrupted it, and the CEO has to look at it. */
  'task-interrupted',
  /** A plan for the team waits for the CEO. */
  'task-planned',
  /** The employee has questions before a plan is possible. */
  'task-unclear',
  'task-plan-accepted',
  'task-plan-rejected',
  /** Somebody got a part of another task. */
  'task-delegated',
  /** Nothing of a divided task is left to do. */
  'task-parts-ended',
  /** Its results are combined into the final report. */
  'task-report-queued',
  /** The same, although something is missing. The CEO agreed. */
  'task-report-approved',
  /** With a final report that is based on less than all parts. */
  'task-completed-partly',
  /** Everything it needs is there, so it is in the queue. */
  'task-ready',
  /** It can't go on, and the CEO has to look at it. */
  'task-blocked',
] as const;
export type TaskEvent = (typeof TASK_EVENTS)[number];

export const FILE_EVENTS = [
  'file-added',
  'file-changed',
  'file-deleted',
] as const;
export type FileEvent = (typeof FILE_EVENTS)[number];

export const MEMORY_EVENTS = [
  'memory-suggested',
  'memory-saved',
  'memory-changed',
  'memory-deleted',
  'memory-refused',
] as const;
export type MemoryEvent = (typeof MEMORY_EVENTS)[number];

export const MEETING_EVENTS = [
  'meeting-created',
  /** An employee has suggested one, and the CEO decides. */
  'meeting-proposed',
  /** It begins or goes on, because the CEO wants it. */
  'meeting-started',
  /** Somebody has said something. */
  'meeting-spoke',
  /** The CEO has said something. */
  'meeting-remarked',
  /** Somebody has answered the CEO. */
  'meeting-answered',
  /** The CEO goes on without an answer. */
  'meeting-answer-skipped',
  /** Everyone has spoken, and the CEO can ask or end it. */
  'meeting-your-turn',
  /** Stopped by the CEO. */
  'meeting-stopped',
  /** Stopped by the emergency pause. */
  'meeting-held',
  /** Stopped by a restart. */
  'meeting-interrupted',
  /** It can't go on, and the CEO has to look at it. */
  'meeting-blocked',
  'meeting-completed',
  'meeting-cancelled',
  /** The CEO has made tasks of action items. */
  'meeting-tasks-added',
] as const;
export type MeetingEvent = (typeof MEETING_EVENTS)[number];

export const APPROVAL_EVENTS = [
  'approval-requested',
  'approval-approved',
  'approval-denied',
  'approval-expired',
  'approval-cancelled',
] as const;
export type ApprovalEvent = (typeof APPROVAL_EVENTS)[number];

export const CONTROL_EVENTS = ['office-paused', 'office-resumed'] as const;
export type ControlEvent = (typeof CONTROL_EVENTS)[number];

/** What happened to all data together. The details are in the history. */
export const OFFICE_BACKUP_EVENTS = [
  'backup-created',
  'backup-failed',
  'backup-restored',
  'restore-failed',
] as const;
export type OfficeBackupEvent = (typeof OFFICE_BACKUP_EVENTS)[number];

interface Happened {
  /** Unique, also after a restart of the backend. */
  id: string;
  /** Milliseconds since 1970. */
  at: number;
}

/** Something an employee really did. Never holds words of a conversation. */
export interface AgentActivity extends Happened {
  agentId: string;
  event: AgentEvent;
  /** Only for `request-failed`. */
  problem?: AiProblem;
}

/** Without the texts of the task. A page that may know them has the task. */
export interface TaskActivity extends Happened {
  /** Whom the task belongs to. */
  agentId: string;
  taskId: string;
  event: TaskEvent;
  /** Only for `task-failed`. */
  problem?: TaskProblem;
}

/** Without its name. A page that may know it has the file. */
export interface FileActivity extends Happened {
  fileId: string;
  event: FileEvent;
}

/** Without its words. */
export interface MemoryActivity extends Happened {
  /** Whose memory it is. Null for shared knowledge. */
  ownerId: string | null;
  event: MemoryEvent;
}

/** Without a word of it. */
export interface MeetingActivity extends Happened {
  /** Who spoke. Otherwise who leads it or has proposed it. */
  agentId: string;
  meetingId: string;
  event: MeetingEvent;
  /** Only for `meeting-blocked`. */
  problem?: MeetingProblem;
}

/** Without the details of the operation. */
export interface ApprovalActivity extends Happened {
  agentId: string;
  event: ApprovalEvent;
  /** The CEO only tried the controls. */
  test: boolean;
}

/** What the CEO did with the whole office. */
export interface ControlActivity extends Happened {
  event: ControlEvent;
}

export interface BackupActivity extends Happened {
  event: OfficeBackupEvent;
}

export type Activity =
  | AgentActivity
  | TaskActivity
  | FileActivity
  | MemoryActivity
  | MeetingActivity
  | ApprovalActivity
  | ControlActivity
  | BackupActivity;

/** One message of the WebSocket. The first one is the snapshot. */
export type LiveEvent =
  | {
      type: 'snapshot';
      control: Control;
      queue: Queue;
      states: AgentStates;
      approvals: readonly ApprovalRequest[];
      activity: readonly Activity[];
    }
  | { type: 'control'; control: Control }
  | { type: 'queue'; queue: Queue }
  | { type: 'states'; states: AgentStates }
  /** Everything that waits for the CEO now. */
  | { type: 'approvals'; approvals: readonly ApprovalRequest[] }
  | { type: 'activity'; activity: Activity }
  /** A new task, or one that has changed. */
  | { type: 'task'; task: Task }
  /** A new meeting, or one that has changed. */
  | { type: 'meeting'; meeting: Meeting }
  /** Gone for good. */
  | {
      type: 'deleted';
      taskIds: readonly string[];
      meetingIds: readonly string[];
    }
  /** The list of files has to be loaded again. */
  | { type: 'files' }
  /** The list of memories has to be loaded again. */
  | { type: 'memories' }
  /** Somebody may do more or less now, which files and tasks show. */
  | { type: 'permissions' }
  /** The profiles have to be loaded again. */
  | { type: 'agents' }
  /** The choice of AI models has to be loaded again. */
  | { type: 'ai' }
  /** The backups have to be loaded again. */
  | { type: 'backups' }
  /** The audit log has new entries. */
  | { type: 'security' }
  /** The figures of the AI have to be loaded again. */
  | { type: 'figures' }
  /** The list of conversations has to be loaded again. */
  | { type: 'conversations' }
  | { type: 'chat'; conversationId: string; event: ChatEvent };

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null;
}

function isQueue(value: unknown): value is Queue {
  return (
    Array.isArray(value) &&
    value.every(
      (entry: unknown) =>
        isObject(entry) &&
        typeof entry.agentId === 'string' &&
        QUEUE_STATES.some((state) => state === entry.state) &&
        (entry.taskId === undefined || typeof entry.taskId === 'string') &&
        (entry.conversationId === undefined ||
          typeof entry.conversationId === 'string') &&
        (entry.memory === undefined || entry.memory === true) &&
        (entry.meetingId === undefined || typeof entry.meetingId === 'string'),
    )
  );
}

function isActivity(value: unknown): value is Activity {
  if (
    !isObject(value) ||
    typeof value.id !== 'string' ||
    typeof value.at !== 'number'
  ) {
    return false;
  }
  const { event } = value;
  if (CONTROL_EVENTS.some((one) => one === event)) return true;
  if (OFFICE_BACKUP_EVENTS.some((one) => one === event)) return true;
  if (FILE_EVENTS.some((one) => one === event)) {
    return typeof value.fileId === 'string';
  }
  if (MEMORY_EVENTS.some((one) => one === event)) {
    return value.ownerId === null || typeof value.ownerId === 'string';
  }
  if (typeof value.agentId !== 'string') return false;
  if (APPROVAL_EVENTS.some((one) => one === event)) {
    return typeof value.test === 'boolean';
  }
  if (TASK_EVENTS.some((one) => one === event)) {
    return (
      typeof value.taskId === 'string' &&
      (value.problem === undefined || isTaskProblem(value.problem))
    );
  }
  if (MEETING_EVENTS.some((one) => one === event)) {
    return (
      typeof value.meetingId === 'string' &&
      (value.problem === undefined || isMeetingProblem(value.problem))
    );
  }
  return (
    AGENT_EVENTS.some((one) => one === event) &&
    (value.problem === undefined || isAiProblem(value.problem))
  );
}

const areTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((one) => typeof one === 'string');

const areApprovals = (value: unknown): value is ApprovalRequest[] =>
  Array.isArray(value) && value.every(isApprovalRequest);

/** Validates an untrusted message before it is used. */
export function isLiveEvent(value: unknown): value is LiveEvent {
  if (!isObject(value)) return false;
  switch (value.type) {
    case 'snapshot':
      return (
        isControl(value.control) &&
        isQueue(value.queue) &&
        isAgentStates(value.states) &&
        areApprovals(value.approvals) &&
        Array.isArray(value.activity) &&
        value.activity.every(isActivity)
      );
    case 'control':
      return isControl(value.control);
    case 'states':
      return isAgentStates(value.states);
    case 'approvals':
      return areApprovals(value.approvals);
    case 'queue':
      return isQueue(value.queue);
    case 'activity':
      return isActivity(value.activity);
    case 'task':
      return isTask(value.task);
    case 'meeting':
      return isMeeting(value.meeting);
    case 'deleted':
      return areTexts(value.taskIds) && areTexts(value.meetingIds);
    case 'files':
    case 'memories':
    case 'permissions':
    case 'agents':
    case 'ai':
    case 'backups':
    case 'security':
    case 'figures':
    case 'conversations':
      return true;
    case 'chat':
      return (
        typeof value.conversationId === 'string' && isChatEvent(value.event)
      );
    default:
      return false;
  }
}
