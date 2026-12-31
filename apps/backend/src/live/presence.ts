import {
  INITIAL_TEAM,
  isAiProblem,
  type AgentState,
  type AgentStates,
  type AgentStatus,
  type LiveEvent,
  type MeetingRole,
  type Queue,
  type QueueState,
} from '@office/shared';

/** The meeting in the conference room. */
interface Room {
  id: string;
  running: boolean;
  /** Only the minutes are missing. */
  closing: boolean;
  participants: readonly string[];
}

/** What a participant does in it, only from the queue and the meeting. */
export function roleIn(
  { id, running, closing }: Omit<Room, 'participants'>,
  queue: Queue,
  agentId: string,
): MeetingRole {
  const active = queue.filter(({ state }) => state !== 'waiting');
  const own = active.find((one) => one.agentId === agentId);
  if (own && own.meetingId !== id) return 'busy';
  if (!running) return 'waiting';
  if (own && closing) return 'minutes';
  if (own) return own.state === 'writing' ? 'speaking' : 'thinking';
  return !closing &&
    active.some(
      ({ meetingId, state }) => meetingId === id && state === 'writing',
    )
    ? 'listening'
    : 'waiting';
}

/** Milliseconds for which the end of a request is shown. */
const SHOW_OUTCOME = 5_000;
/** Longer, because the CEO may have to do something. */
const SHOW_ERROR = 15_000;

const AT_WORK: Record<QueueState, AgentState> = {
  waiting: 'queued',
  reading: 'thinking',
  writing: 'working',
};

type Outcome = Omit<AgentStatus, 'agentId'>;

/** How a request ended, or undefined if this is not an end. */
function outcomeOf(event: LiveEvent): (Outcome & { agentId: string }) | void {
  if (event.type !== 'activity' || !('agentId' in event.activity)) return;
  const { activity } = event;
  const { agentId } = activity;
  switch (activity.event) {
    case 'request-answered':
    case 'task-completed':
    case 'task-planned':
    case 'task-unclear':
    case 'meeting-proposed':
    case 'meeting-spoke':
    case 'meeting-answered':
    case 'meeting-completed':
      return { agentId, state: 'completed' };
    case 'request-cancelled':
    case 'task-cancelled':
      return { agentId, state: 'cancelled' };
    case 'request-failed':
    case 'task-failed':
    case 'meeting-blocked':
      return {
        agentId,
        state: 'error',
        ...(isAiProblem(activity.problem) && { problem: activity.problem }),
      };
  }
}

interface PresenceOptions {
  queue: () => Queue;
  isPaused: () => boolean;
  onChange: (states: AgentStates) => void;
  /** Whether a saved task waits for this employee. */
  hasQueuedTask?: (agentId: string) => boolean;
  /** Undefined while nobody meets. */
  room?: () => Room | undefined;
  showOutcome?: number;
  showError?: number;
}

/**
 * One state for each employee, from the real queue, the pause and how the
 * last request ended. Every page gets the same one. It knows no provider.
 */
export function createPresence({
  queue,
  isPaused,
  onChange,
  hasQueuedTask = () => false,
  room = () => undefined,
  showOutcome = SHOW_OUTCOME,
  showError = SHOW_ERROR,
}: PresenceOptions) {
  const outcomes = new Map<string, Outcome>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let planned = false;

  const stateOf = (agentId: string, now: Queue): Outcome => {
    if (isPaused()) return { state: 'paused' };
    const entry = now.find((one) => one.agentId === agentId);
    if (entry) return { state: AT_WORK[entry.state] };
    return (
      outcomes.get(agentId) ?? {
        state: hasQueuedTask(agentId) ? 'queued' : 'available',
      }
    );
  };
  const everyone = (): readonly AgentStatus[] => {
    const now = queue();
    const meeting = room();
    const present = (agentId: string): Pick<AgentStatus, 'meeting'> => {
      const position = meeting?.participants.indexOf(agentId) ?? -1;
      if (!meeting || position < 0) return {};
      const role = roleIn(meeting, now, agentId);
      // While it is paused, other work is done at the own desk.
      if (role === 'busy' && !meeting.running) return {};
      return { meeting: { id: meeting.id, role, position } };
    };
    return INITIAL_TEAM.employees
      .filter(({ active }) => active)
      .map(({ id }) => ({ agentId: id, ...stateOf(id, now), ...present(id) }));
  };

  let states: AgentStates = { revision: 1, agents: everyone() };

  const update = () => {
    const agents = everyone();
    if (JSON.stringify(agents) === JSON.stringify(states.agents)) return;
    states = { revision: states.revision + 1, agents };
    onChange(states);
  };
  /**
   * A moment later, because leaving the queue and the result are reported one
   * after the other. Otherwise people would seem free in between.
   */
  const plan = () => {
    if (planned) return;
    planned = true;
    setImmediate(() => {
      planned = false;
      update();
    });
  };

  const forget = (agentId: string) => {
    clearTimeout(timers.get(agentId));
    timers.delete(agentId);
    outcomes.delete(agentId);
  };

  const forgetAll = () => {
    for (const agentId of [...outcomes.keys()]) forget(agentId);
  };

  return {
    /** For a page that opens now. */
    current(): AgentStates {
      update();
      return states;
    },

    /** Takes every live event, and uses those that matter here. */
    follow(event: LiveEvent) {
      if (event.type === 'queue') {
        // A new request makes the last result old.
        for (const { agentId } of event.queue) forget(agentId);
      }
      const ended = outcomeOf(event);
      if (ended) {
        const { agentId, ...outcome } = ended;
        forget(agentId);
        outcomes.set(agentId, outcome);
        const time = outcome.state === 'error' ? showError : showOutcome;
        const timer = setTimeout(() => {
          forget(agentId);
          update();
        }, time);
        timers.set(agentId, timer.unref());
      }
      if (event.type === 'control') {
        // The office starts afresh. What was stopped stays in the
        // conversation and the activity, but nobody waits at a desk for it.
        if (!isPaused()) forgetAll();
        update();
      } else if (
        ended ||
        event.type === 'queue' ||
        event.type === 'task' ||
        event.type === 'meeting'
      ) {
        plan();
      }
    },

    /** Results are private to the session, like the conversations. */
    clear() {
      forgetAll();
      plan();
    },
  };
}
