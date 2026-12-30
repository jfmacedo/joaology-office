import { HEALTH_PATH, isHealthResponse } from '@office/shared';

export type BackendState = 'connected' | 'unavailable';

/** Milliseconds from one answer to the next check. */
export const CHECK_INTERVAL = 10_000;
/** A backend that takes longer than this counts as unavailable. */
export const CHECK_TIMEOUT = 5_000;

/** Returns true only if the backend answers with a valid health response. */
export async function checkBackend(signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(HEALTH_PATH, {
      cache: 'no-store',
      ...(signal && { signal }),
    });
    return response.ok && isHealthResponse(await response.json());
  } catch {
    return false;
  }
}

/**
 * Reports the state of the backend now and after every later check, one check
 * at a time. Returns a function that stops it.
 */
export function watchBackend(
  onState: (state: BackendState) => void,
): () => void {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = async () => {
    const attempt = new AbortController();
    const cancel = () => {
      attempt.abort();
    };
    const timeout = setTimeout(cancel, CHECK_TIMEOUT);
    stop.signal.addEventListener('abort', cancel);
    const connected = await checkBackend(attempt.signal);
    clearTimeout(timeout);
    stop.signal.removeEventListener('abort', cancel);
    if (stop.signal.aborted) return;
    onState(connected ? 'connected' : 'unavailable');
    timer = setTimeout(() => void check(), CHECK_INTERVAL);
  };
  void check();
  return () => {
    stop.abort();
    clearTimeout(timer);
  };
}
