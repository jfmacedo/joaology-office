import { useEffect, useState } from 'react';
import { DISPLAY_NAME } from './config/brand.ts';
import { OfficeView } from './office/OfficeView.tsx';
import { checkBackend } from './services/health.ts';

const STATUS_TEXT = {
  checking: 'Checking backend…',
  connected: 'Backend connected',
  unavailable: 'Backend unavailable',
} as const;

export function App() {
  const [status, setStatus] = useState<keyof typeof STATUS_TEXT>('checking');

  useEffect(() => {
    const controller = new AbortController();
    void checkBackend(controller.signal).then((connected) => {
      if (!controller.signal.aborted) {
        setStatus(connected ? 'connected' : 'unavailable');
      }
    });
    return () => {
      controller.abort();
    };
  }, []);

  return (
    <main>
      <h1>{DISPLAY_NAME}</h1>
      <p>
        Early 3D preview with placeholder shapes. No agent features exist yet.
      </p>
      <p role="status">{STATUS_TEXT[status]}</p>
      <OfficeView />
    </main>
  );
}
