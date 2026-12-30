import { useCallback, useSyncExternalStore, type RefObject } from 'react';

function subscribe(onChange: () => void) {
  document.addEventListener('fullscreenchange', onChange);
  return () => {
    document.removeEventListener('fullscreenchange', onChange);
  };
}

/** Whether something fills the screen, and a way to change that. */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const fullscreen = useSyncExternalStore(
    subscribe,
    () => document.fullscreenElement !== null,
  );
  const setFullscreen = useCallback(
    (wanted: boolean) => {
      const change = wanted
        ? ref.current?.requestFullscreen()
        : document.fullscreenElement && document.exitFullscreen();
      // The browser may refuse. The page then simply stays as it is.
      change?.catch(() => undefined);
    },
    [ref],
  );
  return [fullscreen, setFullscreen] as const;
}
