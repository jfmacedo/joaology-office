import { INITIAL_TEAM } from '@office/shared';
import { OfficeDirectory } from '../office/OfficeDirectory.tsx';

const { ceo, departments, employees } = INITIAL_TEAM;

/** The team and the rooms as text. Needs no 3D view. */
export function TeamPage() {
  return (
    <div className="page-content">
      <p className="secondary">
        Profiles only. AI features and live availability are not implemented
        yet.
      </p>
      <div className="team-grid">
        <section className="card" aria-labelledby="team-ceo">
          <h2 id="team-ceo">Leadership</h2>
          <h3>{ceo.displayName} (you)</h3>
          <p className="job-title">{ceo.role}</p>
        </section>
        {departments
          .filter(({ active }) => active)
          .map(({ id, name, description }) => (
            <section
              key={id}
              className="card"
              aria-labelledby={`department-${id}`}
            >
              <h2 id={`department-${id}`}>{name}</h2>
              <p className="secondary">{description}</p>
              {employees
                .filter((one) => one.active && one.departmentId === id)
                .map((employee) => (
                  <div key={employee.id}>
                    <h3>{employee.displayName}</h3>
                    <p className="job-title">{employee.role}</p>
                    <ul>
                      {employee.responsibilities.map((text) => (
                        <li key={text}>{text}</li>
                      ))}
                    </ul>
                  </div>
                ))}
            </section>
          ))}
      </div>
      <OfficeDirectory />
    </div>
  );
}
