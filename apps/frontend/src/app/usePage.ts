import { useSyncExternalStore } from 'react';
import { pageFromHash, type PageId } from './navigation.ts';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
  };
}

/** The current page, kept in the address so Back and bookmarks work. */
export function usePage(): PageId {
  return useSyncExternalStore(subscribe, () =>
    pageFromHash(window.location.hash),
  );
}
