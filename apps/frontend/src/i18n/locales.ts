export const LOCALES = ['en-GB', 'pt-BR'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en-GB';

/** Each in its own language, so that everyone can find theirs. */
export const LOCALE_NAMES: Record<Locale, string> = {
  'en-GB': 'English (United Kingdom)',
  'pt-BR': 'Português (Brasil)',
};
