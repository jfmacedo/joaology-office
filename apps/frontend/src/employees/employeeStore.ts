import { responsibilitiesIn, type AgentProfile } from '@office/shared';
import { useSyncExternalStore } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { loadProfiles } from '../services/employees.ts';

type Profiles = ReadonlyMap<string, AgentProfile>;

/** The profiles as they are stored. Nothing is saved in the browser. */
export function createEmployeeStore() {
  let profiles: Profiles | undefined;
  /** Only the answer to the latest question counts. */
  let question = 0;
  const listeners = new Set<() => void>();
  const set = (next: Profiles | undefined) => {
    profiles = next;
    for (const listener of listeners) listener();
  };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => profiles,

    /** After connecting, and whenever a profile has changed. */
    async load(): Promise<void> {
      const own = ++question;
      const answer = await loadProfiles();
      // Without an answer, what was known stays.
      if (own !== question || typeof answer === 'string') return;
      set(new Map(answer.agents.map((one) => [one.id, one])));
    },

    /** For signing out. */
    reset: () => {
      question++;
      set(undefined);
    },
  };
}

export const employeeStore = createEmployeeStore();

/**
 * What somebody is responsible for now, in the language of the interface.
 * Until the backend has answered, it is what the office has started with.
 */
export function useResponsibilities() {
  const { locale } = useI18n();
  const profiles = useSyncExternalStore(
    employeeStore.subscribe,
    employeeStore.getState,
    employeeStore.getState,
  );
  return ({
    id,
    responsibilities,
  }: {
    id: string;
    responsibilities: readonly string[];
  }): readonly string[] => {
    const stored = profiles?.get(id);
    return stored
      ? responsibilitiesIn(stored, locale === 'pt-BR' ? 'pt' : 'en')
      : responsibilities;
  };
}
