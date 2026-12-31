import { useSyncExternalStore } from 'react';
import {
  preferences,
  type PreferenceName,
  type Preferences,
} from './preferences.ts';

/** A saved choice, and how to change it. Redraws only for this choice. */
export function usePreference<Name extends PreferenceName>(name: Name) {
  const read = (): Preferences[Name] => preferences.get(name);
  const value = useSyncExternalStore(preferences.subscribe, read, read);
  const change = (next: Preferences[Name]) => preferences.set(name, next);
  return [value, change] as const;
}
