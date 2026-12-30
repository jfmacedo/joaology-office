import { isOverdue, totalOf, type TaskState } from '@office/shared';
import { Icon, type IconName } from '../app/Icon.tsx';
import { FigureNotes, PeriodSelect } from '../figures/FigureParts.tsx';
import { useFigureState } from '../figures/figureStore.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useApprovals } from '../live/liveStore.ts';
import { GROUPS } from '../people/roster.ts';
import { useNow } from '../tasks/TaskParts.tsx';
import { useCurrentTasks } from '../tasks/taskStore.ts';

type Tile = readonly [IconName, name: string, value: string | undefined];

/** Something that isn't known has a dash, and never a zero. */
function Tiles({ tiles }: { tiles: readonly Tile[] }) {
  const { t } = useI18n();
  return (
    <dl className="tiles">
      {tiles.map(([icon, name, value]) => (
        <div key={name} className="card">
          <dt>
            <Icon name={icon} />
            {name}
          </dt>
          <dd>
            {value ?? (
              <>
                <span aria-hidden="true">—</span>
                <span className="visually-hidden">{t.notAvailable}</span>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The third mode beside the office and Focus Mode. Only stored facts. */
export function DashboardPage() {
  const { t, locale, format } = useI18n();
  const now = useNow();
  const tasks = useCurrentTasks();
  const approvals = useApprovals()?.length;
  const { figures, current, period } = useFigureState();
  const shown = figures[period];
  const total = shown && totalOf(shown.employees);
  const number = (value: number | undefined) =>
    value === undefined ? undefined : format.number(value);
  const count = (state: TaskState) =>
    number(tasks?.filter((task) => task.state === state).length);
  const people = GROUPS[locale].flatMap(({ people }) => people);
  return (
    <div className="page-content tasks-page">
      {!current && (
        <div className="demo-notice" role="note">
          <p>
            <strong>{t.tasks.unknownTitle}</strong> {t.tasks.unknownText}
          </p>
        </div>
      )}
      <section aria-labelledby="dashboard-now" className="dashboard-part">
        <h2 id="dashboard-now">{t.figures.now}</h2>
        <Tiles
          tiles={[
            ['activity', t.tasks.columns.running.title, count('running')],
            ['clock', t.tasks.states.queued, count('queued')],
            [
              'person-check',
              t.tasks.states.waiting_input,
              count('waiting_input'),
            ],
            [
              'alert',
              t.tasks.overdue,
              number(tasks?.filter((one) => isOverdue(one, now)).length),
            ],
            ['shield-check', t.indicators.approvals, number(approvals)],
          ]}
        />
      </section>
      <section aria-labelledby="dashboard-period" className="dashboard-part">
        <h2 id="dashboard-period">{t.figures.results}</h2>
        <div className="task-controls">
          <PeriodSelect />
        </div>
        <Tiles
          tiles={[
            ['check-circle', t.figures.completed, number(total?.completed)],
            ['alert', t.figures.failed, number(total?.failed)],
            ['close', t.figures.cancelled, number(total?.cancelled)],
            [
              'clock',
              t.figures.workingTime,
              total && format.duration(total.workingMs),
            ],
            ['check-box', t.figures.taskRequests, number(total?.taskRequests)],
            ['chat', t.figures.chatRequests, number(total?.chatRequests)],
            ['document', t.figures.characters, number(total?.characters)],
          ]}
        />
        {total && <FigureNotes totals={total} />}
      </section>
      {shown && (
        <section aria-labelledby="dashboard-team" className="dashboard-part">
          <h2 id="dashboard-team">{t.figures.byEmployee}</h2>
          <div
            className="card file-table figure-table"
            role="region"
            aria-labelledby="dashboard-team"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{t.tasks.employee}</th>
                  <th scope="col">{t.figures.completed}</th>
                  <th scope="col">{t.figures.failed}</th>
                  <th scope="col">{t.figures.cancelled}</th>
                  <th scope="col">{t.figures.workingTime}</th>
                  <th scope="col">{t.figures.taskRequests}</th>
                  <th scope="col">{t.figures.chatRequests}</th>
                  <th scope="col">{t.figures.characters}</th>
                </tr>
              </thead>
              <tbody>
                {shown.employees.map((one) => (
                  <tr key={one.agentId}>
                    <th scope="row">
                      {people.find(({ id }) => id === one.agentId)?.name ??
                        one.agentId}
                    </th>
                    <td>{format.number(one.completed)}</td>
                    <td>{format.number(one.failed)}</td>
                    <td>{format.number(one.cancelled)}</td>
                    <td>{format.duration(one.workingMs)}</td>
                    <td>{format.number(one.taskRequests)}</td>
                    <td>{format.number(one.chatRequests)}</td>
                    <td>{format.number(one.characters)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
