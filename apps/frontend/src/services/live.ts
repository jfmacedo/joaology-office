import {
  CSRF_HEADER,
  EVENTS_PATH,
  isLiveEvent,
  QUEUE_CANCEL_PATH,
  type LiveEvent,
} from '@office/shared';

/** Milliseconds before connecting again. Doubles up to the longest. */
export const FIRST_RETRY = 1_000;
export const LONGEST_RETRY = 10_000;

interface LiveListener {
  onEvent: (event: LiveEvent) => void;
  /** The connection is gone, so nothing is known until the next snapshot. */
  onLost: () => void;
}

/**
 * Listens to the backend and connects again when needed. Every connection
 * starts with a snapshot. Returns a function that stops it.
 */
export function watchLive({ onEvent, onLost }: LiveListener): () => void {
  let socket: WebSocket | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retry = FIRST_RETRY;
  let stopped = false;

  const connect = () => {
    /** What still arrives from an ended connection is ignored. */
    let ended = false;
    const url = new URL(EVENTS_PATH, window.location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const current = new WebSocket(url);
    socket = current;
    current.onmessage = ({ data }) => {
      if (stopped || ended) return;
      let event: unknown;
      try {
        event = JSON.parse(String(data));
      } catch {
        // Not valid either.
      }
      if (!isLiveEvent(event)) {
        // The next snapshot puts everything right.
        ended = true;
        current.close();
        return;
      }
      retry = FIRST_RETRY;
      onEvent(event);
    };
    current.onclose = () => {
      if (stopped) return;
      onLost();
      timer = setTimeout(connect, retry);
      retry = Math.min(retry * 2, LONGEST_RETRY);
    };
  };
  connect();

  return () => {
    stopped = true;
    clearTimeout(timer);
    socket?.close();
  };
}

/** Cancels every request. Returns whether the backend did it. */
export async function cancelQueue(csrfToken: string): Promise<boolean> {
  try {
    const response = await fetch(QUEUE_CANCEL_PATH, {
      method: 'POST',
      headers: { [CSRF_HEADER]: csrfToken },
    });
    return response.ok;
  } catch {
    return false;
  }
}
