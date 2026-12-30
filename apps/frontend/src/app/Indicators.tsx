import { INITIAL_TEAM } from '@office/shared';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { Icon, type IconName } from './Icon.tsx';

const EMPLOYEES = INITIAL_TEAM.employees.filter(({ active }) => active).length;

/** Nothing measures these yet, so no value may be shown. */
const UNAVAILABLE = [
  ['chip', 'activeAgents'],
  ['activity', 'working'],
  ['person-check', 'available'],
  ['clock', 'inProgress'],
  ['check-circle', 'completed'],
  ['shield-check', 'approvals'],
  ['chart', 'aiUsage'],
  ['server', 'system'],
  ['wallet', 'costs'],
] as const satisfies readonly (readonly [
  IconName,
  keyof Messages['indicators'],
])[];

export function Indicators() {
  const { t, format } = useI18n();
  const teamSize = t.indicators.teamSize(format.number(EMPLOYEES));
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
      {UNAVAILABLE.map(([icon, id]) => (
        <div key={id} data-unavailable title={t.notAvailable}>
          <dt>
            <Icon name={icon} />
            {t.indicators[id]}
          </dt>
          <dd>
            <span aria-hidden="true">—</span>
            <span className="visually-hidden">{t.notAvailable}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
