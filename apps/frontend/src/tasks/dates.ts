const two = (value: number) => String(value).padStart(2, '0');

/** For a field of the browser, which shows the computer's time zone. */
export function toDateField(time: number | null): string {
  if (time === null) return '';
  const date = new Date(time);
  const day = [
    String(date.getFullYear()).padStart(4, '0'),
    two(date.getMonth() + 1),
    two(date.getDate()),
  ].join('-');
  return `${day}T${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** The moment that is meant, or null for an empty field. */
export function fromDateField(value: string): number | null {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}
