import { Icon, type IconName } from '../app/Icon.tsx';
import { useI18n } from '../i18n/I18n.ts';
import type { Level } from './eventStore.ts';

const ICONS: Record<Level, IconName> = {
  info: 'info',
  success: 'check-circle',
  warning: 'alert',
  error: 'alert',
};

/** Says the level in words too, because colour alone is not enough. */
export function LevelIcon({ level }: { level: Level }) {
  const { t } = useI18n();
  return (
    <span className="level" data-level={level}>
      <Icon name={ICONS[level]} />
      <span className="visually-hidden">{t.activity.levels[level]}: </span>
    </span>
  );
}

export function EventTime({ at }: { at: number }) {
  const { format } = useI18n();
  const date = new Date(at);
  return (
    <time dateTime={date.toISOString()} title={format.dateTime(date)}>
      {format.time(date)}
    </time>
  );
}

export function Count({ count }: { count: number }) {
  const { t, format } = useI18n();
  if (count < 2) return null;
  const number = format.number(count);
  return (
    <span className="count">
      <span aria-hidden="true">×{number}</span>
      <span className="visually-hidden"> {t.activity.times(number)}</span>
    </span>
  );
}
