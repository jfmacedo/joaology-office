import type { Locale } from './locales.ts';

export interface Format {
  number: (value: number) => string;
  /** Hours, minutes and seconds. */
  time: (date: Date) => string;
  dateTime: (date: Date) => string;
}

/** Times are in the computer's time zone, unless another one is given. */
export function createFormat(locale: Locale, timeZone?: string): Format {
  const number = new Intl.NumberFormat(locale);
  const time = new Intl.DateTimeFormat(locale, {
    timeStyle: 'medium',
    timeZone,
  });
  const dateTime = new Intl.DateTimeFormat(locale, {
    dateStyle: 'long',
    timeStyle: 'medium',
    timeZone,
  });
  return {
    number: (value) => number.format(value),
    time: (date) => time.format(date),
    dateTime: (date) => dateTime.format(date),
  };
}
