import { useEffect, useState } from 'react';
import { eventStore } from '../events/eventStore.ts';
import { useI18n } from '../i18n/I18n.ts';
import { watchBackend, type BackendState } from '../services/health.ts';

/** Keeps its own state, so a change redraws nothing else. */
export function BackendStatus() {
  const { t } = useI18n();
  const [state, setState] = useState<BackendState | 'checking'>('checking');
  useEffect(
    () =>
      watchBackend((next) => {
        setState(next);
        eventStore.reportBackend(next);
      }),
    [],
  );
  return (
    <p className="backend-status" role="status" data-state={state}>
      {t.backend[state]}
    </p>
  );
}
