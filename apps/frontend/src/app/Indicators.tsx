import { INITIAL_TEAM } from '@office/shared';
import { Icon, type IconName } from './Icon.tsx';

const EMPLOYEES = INITIAL_TEAM.employees.filter(({ active }) => active).length;

/** Nothing measures these yet, so no value may be shown. */
const UNAVAILABLE: readonly (readonly [IconName, string])[] = [
  ['chip', 'Active agents'],
  ['activity', 'Working'],
  ['person-check', 'Available'],
  ['clock', 'In progress'],
  ['check-circle', 'Completed'],
  ['shield-check', 'Approvals'],
  ['chart', 'AI usage'],
  ['server', 'System'],
  ['wallet', 'Costs'],
];

export function Indicators() {
  return (
    <dl className="indicators" aria-label="Company overview">
      <div title={`${String(EMPLOYEES)} employees and the CEO`}>
        <dt>
          <Icon name="people" />
          Team
        </dt>
        <dd>
          {EMPLOYEES + 1}
          <span className="visually-hidden">
            : {EMPLOYEES} employees and the CEO
          </span>
        </dd>
      </div>
      {UNAVAILABLE.map(([icon, label]) => (
        <div key={label} data-unavailable title="Not available yet">
          <dt>
            <Icon name={icon} />
            {label}
          </dt>
          <dd>
            <span aria-hidden="true">—</span>
            <span className="visually-hidden">Not available yet</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
