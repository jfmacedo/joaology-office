import { Icon, type IconName } from '../app/Icon.tsx';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { Portrait } from './Portrait.tsx';
import { findPerson } from './roster.ts';

type Item = readonly [IconName, keyof Messages['profile']];

/** Nothing reports these yet, so none may show a value. */
const UNAVAILABLE: readonly Item[] = [
  ['clock', 'availability'],
  ['activity', 'currentActivity'],
  ['check-box', 'currentTasks'],
  ['document', 'recentActivity'],
  ['chip', 'aiModel'],
];

const PLANNED_ACTIONS: readonly Item[] = [
  ['chat', 'startConversation'],
  ['check-box', 'assignTask'],
  ['document', 'taskHistory'],
  ['camera', 'scheduleMeeting'],
  ['target', 'locate'],
  ['chart', 'performance'],
];

export function EmployeeProfile({ selectedId }: { selectedId: string | null }) {
  const { t, locale } = useI18n();
  const person = findPerson(selectedId, locale);
  if (!person) {
    return <p className="secondary">{t.profile.empty}</p>;
  }
  const { name, role, department, avatarId, responsibilities, isCeo } = person;
  return (
    <article className="profile" aria-label={name}>
      {/* A new element each time, so no earlier picture stays while loading. */}
      <Portrait key={avatarId} avatarId={avatarId} size="large" />
      <div>
        <h3>{isCeo ? `${name} (${t.you})` : name}</h3>
        <p>{role}</p>
        <p className="badge">{department}</p>
      </div>
      {isCeo ? (
        <p className="secondary">{t.profile.ceoHelp}</p>
      ) : (
        <>
          <section>
            <h4>{t.profile.responsibilities}</h4>
            <ul>
              {responsibilities.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
          <section>
            <h4>{t.profile.aiActivity}</h4>
            <p className="secondary">{t.profile.aiNotConnected}</p>
            <dl className="facts">
              {UNAVAILABLE.map(([icon, id]) => (
                <div key={id}>
                  <dt>
                    <Icon name={icon} />
                    {t.profile[id]}
                  </dt>
                  <dd>
                    <span aria-hidden="true">—</span>
                    <span className="visually-hidden">{t.notAvailable}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h4>{t.profile.actions}</h4>
            <div className="planned-actions">
              {PLANNED_ACTIONS.map(([icon, id]) => (
                <button
                  key={id}
                  type="button"
                  aria-disabled="true"
                  aria-label={`${t.profile[id]}, ${t.planned.toLowerCase()}`}
                >
                  <Icon name={icon} />
                  <span>
                    {t.profile[id]}
                    <span className="planned">{t.planned}</span>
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
