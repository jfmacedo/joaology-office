import type { EmployeeFailure } from '../services/employees.ts';
import { useI18n } from '../i18n/I18n.ts';

/** What became of a change, and a way on if the form is out of date. */
export function SaveState({
  failure,
  saved,
  onReload,
}: {
  failure: EmployeeFailure | undefined;
  saved: boolean;
  onReload: () => void;
}) {
  const { t } = useI18n();
  const canReload = failure === 'outdated' || failure === 'not_confirmed';
  return (
    <>
      <div role="alert" className="problem">
        {failure && t.employee.failures[failure]}
      </div>
      {canReload && (
        <button type="button" onClick={onReload}>
          {t.employee.reload}
        </button>
      )}
      <p role="status" className="secondary">
        {saved && t.employee.saved}
      </p>
    </>
  );
}

/** While something is loaded, or if that has failed. */
export function Loading({
  failure,
  onReload,
}: {
  failure: EmployeeFailure | undefined;
  onReload: () => void;
}) {
  const { t } = useI18n();
  return failure ? (
    <div className="task-detail">
      <p role="alert" className="problem">
        {t.employee.failures[failure]}
      </p>
      <button type="button" onClick={onReload}>
        {t.employee.reload}
      </button>
    </div>
  ) : (
    <p role="status">{t.employee.loading}</p>
  );
}
