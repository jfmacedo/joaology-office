import { createContext, useContext } from 'react';
import { enGB, type Messages } from './en-GB.ts';
import { createFormat, type Format } from './format.ts';
import { DEFAULT_LOCALE, type Locale } from './locales.ts';
import { ptBR } from './pt-BR.ts';

export interface I18n {
  locale: Locale;
  /** The texts of the interface. */
  t: Messages;
  format: Format;
}

export const I18N: Record<Locale, I18n> = {
  'en-GB': { locale: 'en-GB', t: enGB, format: createFormat('en-GB') },
  'pt-BR': { locale: 'pt-BR', t: ptBR, format: createFormat('pt-BR') },
};

export const I18nContext = createContext(I18N[DEFAULT_LOCALE]);

/** The texts and formats of the current language. */
export function useI18n(): I18n {
  return useContext(I18nContext);
}
