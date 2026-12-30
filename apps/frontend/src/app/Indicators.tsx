import { INITIAL_TEAM } from '@office/shared';

const EMPLOYEES = INITIAL_TEAM.employees.filter(({ active }) => active).length;

/** Nothing measures these yet, so no value may be shown. */
const UNAVAILABLE = [
  'Active agents',
  'Working',
  'Available',
  'In progress',
  'Completed',
  'Approvals',
  'AI usage',
  'System',
  'Costs',
];

export function Indicators() {
  return (
    <dl className="indicators" aria-label="Company overview">
      <div title={`${String(EMPLOYEES)} employees and the CEO`}>
        <dt>Team</dt>
        <dd>
          {EMPLOYEES + 1}
          <span className="visually-hidden">
            : {EMPLOYEES} employees and the CEO
          </span>
        </dd>
      </div>
      {UNAVAILABLE.map((label) => (
        <div key={label} title="Not available yet">
          <dt>{label}</dt>
          <dd>
            <span aria-hidden="true">—</span>
            <span className="visually-hidden">Not available yet</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
