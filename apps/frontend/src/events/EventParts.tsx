import { Icon, type IconName } from '../app/Icon.tsx';
import type { Level } from './eventStore.ts';

const ICONS: Record<Level, readonly [IconName, string]> = {
  info: ['info', 'Information'],
  success: ['check-circle', 'Success'],
  warning: ['alert', 'Warning'],
  error: ['alert', 'Error'],
};

/** Says the level in words too, because colour alone is not enough. */
export function LevelIcon({ level }: { level: Level }) {
  const [icon, label] = ICONS[level];
  return (
    <span className="level" data-level={level}>
      <Icon name={icon} />
      <span className="visually-hidden">{label}: </span>
    </span>
  );
}

const TIME = new Intl.DateTimeFormat('en-IE', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

export function EventTime({ at }: { at: number }) {
  const date = new Date(at);
  return <time dateTime={date.toISOString()}>{TIME.format(date)}</time>;
}

export function Count({ count }: { count: number }) {
  if (count < 2) return null;
  return (
    <span className="count">
      <span aria-hidden="true">×{count}</span>
      <span className="visually-hidden"> {count} times</span>
    </span>
  );
}
