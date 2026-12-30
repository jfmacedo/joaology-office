import { loadChoice, saveChoice } from '../config/storage.ts';

export const LOCALES = ['en-GB', 'pt-BR'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en-GB';

/** Each in its own language, so that everyone can find theirs. */
export const LOCALE_NAMES: Record<Locale, string> = {
  'en-GB': 'English (United Kingdom)',
  'pt-BR': 'Português (Brasil)',
};

const STORAGE_KEY = 'office.language';

export function isLocale(value: unknown): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

export function loadLocale(storage?: () => Storage): Locale {
  return loadChoice(STORAGE_KEY, isLocale, DEFAULT_LOCALE, storage);
}

export function saveLocale(locale: Locale, storage?: () => Storage): void {
  saveChoice(STORAGE_KEY, locale, storage);
}
