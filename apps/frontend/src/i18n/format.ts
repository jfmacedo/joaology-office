import type { Locale } from './locales.ts';

export interface Format {
  number: (value: number) => string;
  /** 50 becomes 50%. */
  percent: (value: number) => string;
  /** Hours, minutes and seconds. */
  time: (date: Date) => string;
  dateTime: (date: Date) => string;
  /** Without seconds and with a short month. */
  shortDateTime: (date: Date) => string;
}

/** Times are in the computer's time zone, unless another one is given. */
export function createFormat(locale: Locale, timeZone?: string): Format {
  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: 'percent' });
  const time = new Intl.DateTimeFormat(locale, {
    timeStyle: 'medium',
    timeZone,
  });
  const dateTime = new Intl.DateTimeFormat(locale, {
    dateStyle: 'long',
    timeStyle: 'medium',
    timeZone,
  });
  const shortDateTime = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  });
  return {
    number: (value) => number.format(value),
    percent: (value) => percent.format(value / 100),
    time: (date) => time.format(date),
    dateTime: (date) => dateTime.format(date),
    shortDateTime: (date) => shortDateTime.format(date),
  };
}
