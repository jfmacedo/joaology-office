/** Stops all AI work at once. Needs a session, like everything here. */
export const PAUSE_PATH = '/api/control/pause';
export const RESUME_PATH = '/api/control/resume';
/** The same as the pause, and every session ends too. */
export const PAUSE_EVERYWHERE_PATH = '/api/control/pause-everywhere';
/** The decision goes to /:id/decision, and a harmless test to /test. */
export const APPROVALS_PATH = '/api/approvals';

/** Minutes until a request for approval is refused by itself. */
export const APPROVAL_MINUTES = 60;

/** Everything that the emergency pause stops, each on its own. */
export const STOP_PARTS = [
  'ai',
  'deletion',
  'approvals',
  'tasks',
  'meetings',
  /** Only if the CEO wanted to sign out everywhere. */
  'sessions',
  /** That the pause itself is saved, so that a restart doesn't end it. */
  'state',
] as const;
export type StopPart = (typeof STOP_PARTS)[number];

/** What is known about one part. Only numbers, and never what it was about. */
export interface StopLine {
  part: StopPart;
  /** So many have certainly ended. */
  stopped: number;
  /** So many were told to end, and haven't yet. */
  pending: number;
  /** The end of something could not be seen or saved. */
  unconfirmed: boolean;
}

/**
 * Whether the AI may work. Resuming must name the pause that it ends. The
 * report is missing until everything was told to stop.
 */
export type Control =
  | { paused: false }
  | {
      paused: true;
      id: string;
      since: number;
      report?: readonly StopLine[];
      /** Made by the command, which can't write to the audit log. */
      fromTerminal?: true;
    };

/** One exact operation that waits for the CEO. */
export interface ApprovalRequest {
  id: string;
  agentId: string;
  /** Missing for a test. */
  taskId?: string;
  tool: string;
  scope: string;
  /** Complete, because the CEO decides about exactly this. */
  parameters: Readonly<Record<string, string>>;
  /** Changes with every detail, so a decision fits only what was shown. */
  digest: string;
  at: number;
  expiresAt: number;
  /** Made by the CEO to try the controls. It can never do anything. */
  test: boolean;
}

export const APPROVAL_DECISIONS = ['approve', 'deny'] as const;
export type ApprovalDecision = (typeof APPROVAL_DECISIONS)[number];

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null;
}

const isCount = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0;

const isStopLine = (value: unknown): value is StopLine =>
  isObject(value) &&
  STOP_PARTS.some((part) => part === value.part) &&
  isCount(value.stopped) &&
  isCount(value.pending) &&
  typeof value.unconfirmed === 'boolean';

/** Validates an untrusted value before it is used. */
export function isControl(value: unknown): value is Control {
  return (
    isObject(value) &&
    (value.paused === false ||
      (value.paused === true &&
        typeof value.id === 'string' &&
        typeof value.since === 'number' &&
        (value.report === undefined ||
          (Array.isArray(value.report) && value.report.every(isStopLine))) &&
        (value.fromTerminal === undefined || value.fromTerminal === true)))
  );
}

/** Validates an untrusted value before it is used. */
export function isApprovalRequest(value: unknown): value is ApprovalRequest {
  return (
    isObject(value) &&
    [value.id, value.agentId, value.tool, value.scope, value.digest].every(
      (text) => typeof text === 'string',
    ) &&
    (value.taskId === undefined || typeof value.taskId === 'string') &&
    isObject(value.parameters) &&
    Object.values(value.parameters).every((text) => typeof text === 'string') &&
    typeof value.at === 'number' &&
    typeof value.expiresAt === 'number' &&
    typeof value.test === 'boolean'
  );
}
