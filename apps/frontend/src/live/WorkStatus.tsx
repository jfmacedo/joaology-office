import type { AgentStatus, MeetingRole } from '@office/shared';
import { Icon, type IconName } from '../app/Icon.tsx';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.ts';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useAgentStatus, useQueue, workOf } from './liveStore.ts';

export function Dots() {
  const still = usePrefersReducedMotion();
  return (
    <span className="dots" data-still={still} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

/** What a sign can show: a state, or the part somebody has in a meeting. */
export type Sign = AgentStatus['state'] | Exclude<MeetingRole, 'busy'>;

const ICONS = {
  queued: 'clock',
  working: 'activity',
  completed: 'check-circle',
  paused: 'pause',
  cancelled: 'close',
  error: 'alert',
  speaking: 'chat',
  listening: 'ear',
  waiting: 'hourglass',
  minutes: 'pencil',
} as const satisfies Partial<Record<Sign, IconName>>;

/** In a meeting its part comes first, unless there is other work to do. */
export function signOf({ state, meeting }: AgentStatus): Sign {
  return meeting && meeting.role !== 'busy' ? meeting.role : state;
}

/** The sign in words. Thinking means the same with and without a meeting. */
export const signText = (
  { agentStates, meetingRoles }: Messages,
  sign: Sign,
) =>
  sign in meetingRoles
    ? meetingRoles[sign as keyof typeof meetingRoles]
    : agentStates[sign as AgentStatus['state']];

/** The state in one sign. Its words must be beside it or in a label. */
export function StateSign({ state }: { state: Sign }) {
  return (
    <span className="state-sign" data-state={state} aria-hidden="true">
      {state === 'available' ? (
        <i className="state-dot" />
      ) : state === 'thinking' ? (
        <Dots />
      ) : (
        <Icon name={ICONS[state]} />
      )}
    </span>
  );
}

/** Why it went wrong, in a sentence. */
export function problemOf(
  { chat, queue }: Messages,
  problem: AgentStatus['problem'],
): string | undefined {
  if (!problem) return undefined;
  return problem === 'unavailable' ? queue.unavailable : chat.problems[problem];
}

/** The state in words, with the place in the queue or the reason. */
export function useStateText(status: AgentStatus | undefined): string {
  const { t, format } = useI18n();
  const position = workOf(useQueue(), status?.agentId ?? '')?.position;
  if (!status) return t.notAvailable;
  const { state, problem } = status;
  const sign = signOf(status);
  if (sign !== state) return signText(t, sign);
  if (state === 'queued' && position !== undefined) {
    return t.queue.waiting(format.number(position));
  }
  const reason = problemOf(t, problem);
  return reason ? `${t.agentStates[state]}. ${reason}` : t.agentStates[state];
}

/** A small mark for lists. Nothing for the CEO, or while nothing is known. */
export function WorkStatus({ personId }: { personId: string }) {
  const status = useAgentStatus(personId);
  const text = useStateText(status);
  if (!status) return null;
  return (
    <span className="work-status" data-state={signOf(status)} title={text}>
      <StateSign state={signOf(status)} />
      <span className="visually-hidden">{text}</span>
    </span>
  );
}

/** The sign and its words. A dash while nothing is known. */
export function StateLabel({ personId }: { personId: string }) {
  const { t } = useI18n();
  const status = useAgentStatus(personId);
  const text = useStateText(status);
  if (!status) {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="visually-hidden">{t.notAvailable}</span>
      </>
    );
  }
  return <SignLabel sign={signOf(status)} title={text} />;
}

export function SignLabel({ sign, title }: { sign: Sign; title?: string }) {
  const { t } = useI18n();
  return (
    <span className="state-label" title={title}>
      <StateSign state={sign} />
      {signText(t, sign)}
    </span>
  );
}
