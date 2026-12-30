import { usePreference } from '../config/usePreference.ts';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.ts';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useQueue, workOf, type Work } from './liveStore.ts';

export function Dots() {
  const [motion] = usePreference('motion');
  const prefersReduced = usePrefersReducedMotion();
  const still = motion === 'reduced' || (motion === 'system' && prefersReduced);
  return (
    <span className="dots" data-still={still} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

export function workText(
  { queue }: Messages,
  { state, position }: Work,
  format: (value: number) => string,
): string {
  return state === 'waiting'
    ? queue.waiting(format(position ?? 1))
    : queue[state];
}

/** A small mark for lists: dots while answering, or the place in the queue. */
export function WorkStatus({ personId }: { personId: string }) {
  const { t, format } = useI18n();
  const work = workOf(useQueue(), personId);
  if (!work) return null;
  const text = workText(t, work, format.number);
  return (
    <span className="work-status" data-state={work.state} title={text}>
      {work.state === 'waiting' ? (
        <span aria-hidden="true">{format.number(work.position ?? 1)}</span>
      ) : (
        <Dots />
      )}
      <span className="visually-hidden">{text}</span>
    </span>
  );
}
