import { Dialog } from '../app/Dialog.tsx';
import { useI18n } from '../i18n/I18n.ts';
import type { Person } from '../people/roster.ts';
import { FigureNotes, PeriodSelect } from './FigureParts.tsx';
import { useCurrentFigures, useFigureState } from './figureStore.ts';

/** Only what is stored. No score, and no comparison with anybody. */
export function PerformanceDialog({
  person,
  onClose,
}: {
  person: Person;
  onClose: () => void;
}) {
  const { t, format } = useI18n();
  const { period } = useFigureState();
  const own = useCurrentFigures(period)?.employees.find(
    ({ agentId }) => agentId === person.id,
  );
  const facts = own && [
    [t.figures.completed, format.number(own.completed)],
    [t.figures.failed, format.number(own.failed)],
    [t.figures.cancelled, format.number(own.cancelled)],
    [t.figures.workingTime, format.duration(own.workingMs)],
    [t.figures.taskRequests, format.number(own.taskRequests)],
    [t.figures.chatRequests, format.number(own.chatRequests)],
    [t.figures.characters, format.number(own.characters)],
  ];
  return (
    <Dialog title={t.figures.performanceOf(person.name)} onClose={onClose}>
      <div className="task-controls">
        <PeriodSelect />
      </div>
      {facts ? (
        <>
          <dl className="facts">
            {facts.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <FigureNotes totals={own} />
        </>
      ) : (
        <p role="status">{t.figures.notKnown}</p>
      )}
      <div className="confirm-actions">
        <button type="button" onClick={onClose}>
          {t.tasks.close}
        </button>
      </div>
    </Dialog>
  );
}
