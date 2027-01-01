import { INITIAL_TEAM } from '@office/shared';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useApprovals, useControl, useQueue } from '../live/liveStore.ts';
import { Icon, type IconName } from './Icon.tsx';

const EMPLOYEES = INITIAL_TEAM.employees.filter(({ active }) => active).length;

/** Those without a value below may not show one yet. */
const ITEMS = [
  ['chip', 'activeAgents'],
  ['activity', 'working'],
  ['person-check', 'available'],
  ['clock', 'inProgress'],
  ['check-circle', 'completed'],
  ['shield-check', 'approvals'],
  ['chart', 'aiUsage'],
  ['server', 'system'],
] as const satisfies readonly (readonly [
  IconName,
  keyof Messages['indicators'],
])[];

export function Indicators() {
  const { t, format } = useI18n();
  const teamSize = t.indicators.teamSize(format.number(EMPLOYEES));
  const queue = useQueue();
  const working = queue?.filter(({ state }) => state !== 'waiting').length;
  const approvals = useApprovals()?.length;
  const control = useControl();
  const paused = control?.paused;
  const measured: Partial<
    Record<keyof Messages['indicators'], { value: string; help: string }>
  > = {
    ...(working !== undefined && {
      working: { value: format.number(working), help: t.queue.workingHelp },
    }),
    ...(approvals !== undefined && {
      approvals: {
        value: format.number(approvals),
        help: t.supervision.approvals,
      },
    }),
    ...(paused !== undefined && {
      system: {
        value: paused ? t.supervision.paused : t.supervision.running,
        help: paused ? t.supervision.pausedHelp : t.supervision.runningHelp,
      },
    }),
  };
  return (
    <dl className="indicators" aria-label={t.indicators.label}>
      <div title={teamSize}>
        <dt>
          <Icon name="people" />
          {t.indicators.team}
        </dt>
        <dd>
          {format.number(EMPLOYEES + 1)}
          <span className="visually-hidden">: {teamSize}</span>
        </dd>
      </div>
      {ITEMS.map(([icon, id]) => {
        const known = measured[id];
        return (
          <div
            key={id}
            data-unavailable={known ? undefined : true}
            data-paused={id === 'system' && paused ? true : undefined}
            title={known?.help ?? t.notAvailable}
          >
            <dt>
              <Icon name={icon} />
              {t.indicators[id]}
            </dt>
            <dd>
              {known ? (
                known.value
              ) : (
                <>
                  <span aria-hidden="true">—</span>
                  <span className="visually-hidden">{t.notAvailable}</span>
                </>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
