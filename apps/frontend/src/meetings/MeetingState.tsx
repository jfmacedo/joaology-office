import type { Meeting } from '@office/shared';
import { useI18n } from '../i18n/I18n.ts';

/** In the same colours as the states of tasks. */
export function MeetingState({ state }: Pick<Meeting, 'state'>) {
  const { t } = useI18n();
  return (
    <span
      className="task-state"
      data-state={state === 'waiting' ? 'waiting_input' : state}
    >
      {t.meetings.states[state]}
    </span>
  );
}
