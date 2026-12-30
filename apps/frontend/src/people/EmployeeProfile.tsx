import { Icon, type IconName } from '../app/Icon.tsx';
import { Portrait } from './Portrait.tsx';
import { findPerson } from './roster.ts';

/** Nothing reports these yet, so none may show a value. */
const UNAVAILABLE: readonly (readonly [IconName, string])[] = [
  ['clock', 'Availability'],
  ['activity', 'Current activity'],
  ['check-box', 'Current tasks'],
  ['document', 'Recent activity'],
  ['chip', 'AI model'],
];

const PLANNED_ACTIONS: readonly (readonly [IconName, string])[] = [
  ['chat', 'Start conversation'],
  ['check-box', 'Assign task'],
  ['document', 'Task history'],
  ['camera', 'Schedule meeting'],
  ['target', 'Locate employee'],
  ['chart', 'Performance'],
];

export function EmployeeProfile({ selectedId }: { selectedId: string | null }) {
  const person = findPerson(selectedId);
  if (!person) {
    return (
      <p className="secondary">
        Select someone in the list or in the office to see their profile.
      </p>
    );
  }
  const { name, role, department, avatarId, responsibilities, isCeo } = person;
  return (
    <article className="profile" aria-label={name}>
      {/* A new element each time, so no earlier picture stays while loading. */}
      <Portrait key={avatarId} avatarId={avatarId} size="large" />
      <div>
        <h3>{isCeo ? `${name} (you)` : name}</h3>
        <p>{role}</p>
        <p className="badge">{department}</p>
      </div>
      {isCeo ? (
        <p className="secondary">
          You control this character: click the floor, or use W, A, S, D or the
          arrow keys in the 3D view.
        </p>
      ) : (
        <>
          <section>
            <h4>Responsibilities</h4>
            <ul>
              {responsibilities.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
          <section>
            <h4>AI activity</h4>
            <p className="secondary">AI is not connected yet.</p>
            <dl className="facts">
              {UNAVAILABLE.map(([icon, label]) => (
                <div key={label}>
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
          </section>
          <section>
            <h4>Actions</h4>
            <div className="planned-actions">
              {PLANNED_ACTIONS.map(([icon, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-disabled="true"
                  aria-label={`${label}, planned`}
                >
                  <Icon name={icon} />
                  <span>
                    {label}
                    <span className="planned">Planned</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </article>
  );
}
