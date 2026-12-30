import { INITIAL_TEAM } from '@office/shared';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useQueue } from '../live/liveStore.ts';
import { Icon, type IconName } from './Icon.tsx';

const EMPLOYEES = INITIAL_TEAM.employees.filter(({ active }) => active).length;

/** Only `working` is measured. The others may not show a value yet. */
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
        const value = id === 'working' ? working : undefined;
        const known = value !== undefined;
        return (
          <div
            key={id}
            data-unavailable={known ? undefined : true}
            title={known ? t.queue.workingHelp : t.notAvailable}
          >
            <dt>
              <Icon name={icon} />
              {t.indicators[id]}
            </dt>
            <dd>
              {known ? (
                format.number(value)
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
