import type { Locale } from './locales.ts';

export interface Format {
  number: (value: number) => string;
  /** 50 becomes 50%. */
  percent: (value: number) => string;
  /** Bytes in a readable unit, such as 2.5 MB. */
  size: (bytes: number) => string;
  /** The two largest units, such as 3 mins 20 secs. */
  duration: (milliseconds: number) => string;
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
  const sizeIn = (unit: string) =>
    new Intl.NumberFormat(locale, {
      style: 'unit',
      unit,
      maximumFractionDigits: 1,
    });
  const bytes = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'byte',
    unitDisplay: 'long',
  });
  const kilobytes = sizeIn('kilobyte');
  const megabytes = sizeIn('megabyte');
  const amountIn = (unit: string) =>
    new Intl.NumberFormat(locale, { style: 'unit', unit });
  const [hours, minutes, seconds] = [
    amountIn('hour'),
    amountIn('minute'),
    amountIn('second'),
  ] as const;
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
    size: (value) => {
      if (value < 1024) return bytes.format(value);
      return value < 1024 ** 2
        ? kilobytes.format(value / 1024)
        : megabytes.format(value / 1024 ** 2);
    },
    duration: (value) => {
      const total = Math.round(value / 1000);
      const parts = [
        [hours, Math.floor(total / 3600)],
        [minutes, Math.floor(total / 60) % 60],
        [seconds, total % 60],
      ] as const;
      const first = parts.findIndex(([, amount]) => amount > 0);
      if (first < 0) return seconds.format(0);
      return parts
        .slice(first, first + 2)
        .filter(([, amount]) => amount > 0)
        .map(([unit, amount]) => unit.format(amount))
        .join(' ');
    },
    time: (date) => time.format(date),
    dateTime: (date) => dateTime.format(date),
    shortDateTime: (date) => shortDateTime.format(date),
  };
}
