import type { AgentStatus } from '@office/shared';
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

const ICONS = {
  queued: 'clock',
  working: 'activity',
  completed: 'check-circle',
  paused: 'pause',
  cancelled: 'close',
  error: 'alert',
} as const satisfies Partial<Record<AgentStatus['state'], IconName>>;

/** The state in one sign. Its words must be beside it or in a label. */
export function StateSign({ state }: { state: AgentStatus['state'] }) {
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
    <span className="work-status" data-state={status.state} title={text}>
      <StateSign state={status.state} />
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
  return (
    <span className="state-label" title={text}>
      <StateSign state={status.state} />
      {t.agentStates[status.state]}
    </span>
  );
}
