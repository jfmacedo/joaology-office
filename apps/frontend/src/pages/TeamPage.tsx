import { useResponsibilities } from '../employees/employeeStore.ts';
import { teamIn } from '../i18n/content.ts';
import { useI18n } from '../i18n/I18n.ts';
import { OfficeDirectory } from '../office/OfficeDirectory.tsx';

/** The team and the rooms as text. Needs no 3D view. */
export function TeamPage() {
  const { t, locale } = useI18n();
  const responsibilitiesOf = useResponsibilities();
  const { ceo, departments, employees } = teamIn(locale);
  return (
    <div className="page-content">
      <p className="secondary">{t.team.note}</p>
      <div className="team-grid">
        <section className="card" aria-labelledby="team-ceo">
          <h2 id="team-ceo">{t.people.leadership}</h2>
          <h3>
            {ceo.displayName} ({t.you})
          </h3>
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
                      {responsibilitiesOf(employee).map((text) => (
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
