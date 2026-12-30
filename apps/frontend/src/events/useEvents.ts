import { useSyncExternalStore } from 'react';
import { eventStore, type EventState } from './eventStore.ts';

/** Redraws only the components that use it. */
export function useEvents<Key extends keyof EventState>(
  key: Key,
): EventState[Key] {
  const read = () => eventStore.getState()[key];
  return useSyncExternalStore(eventStore.subscribe, read, read);
}
