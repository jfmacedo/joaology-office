import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';

/** Loads one more page of a list. */
export function ShowOlder({
  label,
  load,
}: {
  label: string;
  /** Why it didn't work, if it didn't. */
  load: () => Promise<string | undefined>;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="task-controls">
      <button
        type="button"
        aria-disabled={busy}
        onClick={() => {
          if (busy) return;
          setBusy(true);
          void load().then((failure) => {
            setBusy(false);
            setFailed(failure !== undefined);
          });
        }}
      >
        {label}
      </button>
      <p role="alert" className="problem">
        {failed && t.security.failures.unreachable}
      </p>
    </div>
  );
}
