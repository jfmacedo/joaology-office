import { useEffect, useState } from 'react';
import { watchBackend, type BackendState } from '../services/health.ts';

const TEXT: Record<BackendState | 'checking', string> = {
  checking: 'Checking backend…',
  connected: 'Backend connected',
  unavailable: 'Backend unavailable',
};

/** Keeps its own state, so a change redraws nothing else. */
export function BackendStatus() {
  const [state, setState] = useState<BackendState | 'checking'>('checking');
  useEffect(() => watchBackend(setState), []);
  return (
    <p className="backend-status" role="status" data-state={state}>
      {TEXT[state]}
    </p>
  );
}
