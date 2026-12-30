/** The languages that days are written in here. */
type DateLanguage = 'en' | 'pt';

const FORMATS = {
  en: new Intl.DateTimeFormat('en-GB', { dateStyle: 'full' }),
  pt: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' }),
};

export const longDate = (day: Date, language: DateLanguage) =>
  FORMATS[language].format(day);

/** From Sunday. "Segunda" alone also means second, as in a world war. */
const WEEKDAYS = [
  'sundays?|domingos?',
  ...['monday|segunda', 'tuesday|terça', 'wednesday|quarta'],
  ...['thursday|quinta', 'friday|sexta'],
  'saturdays?|sábados?',
].map((names) => {
  const [english = '', portuguese = ''] = names.split('|');
  const pattern = /domingo|sábado/.test(portuguese)
    ? names
    : `${english}s?|${portuguese}s?[- ]feiras?|(?<=(?:na|até|nesta|esta|próxima|para) )${portuguese}`;
  return new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'iu');
});

const WEEKEND = /weekend|(?:fim|final) de semana/i;

/**
 * The dates of tomorrow, a week, the weekend and the weekdays that a message names, always the
 * next ones. Small models calculate them wrongly.
 */
export function namedDays(message: string, today: Date): Date[] {
  const after = (days: number) => {
    const day = new Date(today);
    day.setDate(day.getDate() + days);
    return day;
  };
  // A whole week starts on the next Monday, unless it is this one.
  if (
    /(?<!\p{L})(?:week|semana)(?!\p{L})/iu.test(message.replace(WEEKEND, ''))
  ) {
    const start = /this week|(?:esta|nesta) semana/i.test(message)
      ? 1
      : (1 - today.getDay() + 7) % 7 || 7;
    return Array.from({ length: 7 }, (_, index) => after(start + index));
  }
  const found = new Set<number>();
  if (WEEKEND.test(message)) {
    const saturday = (6 - today.getDay() + 7) % 7 || 7;
    found.add(saturday).add(saturday + 1);
  }
  if (/tomorrow|amanh[ãa]/i.test(message)) found.add(1);
  WEEKDAYS.forEach((pattern, weekday) => {
    if (pattern.test(message)) {
      found.add((weekday - today.getDay() + 7) % 7 || 7);
    }
  });
  return [...found].toSorted((a, b) => a - b).map(after);
}
