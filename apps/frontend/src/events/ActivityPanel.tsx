import { useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { PANEL_LIMITS } from '../app/panelSize.ts';
import { ResizeHandle } from '../app/ResizeHandle.tsx';
import { usePanelOpen } from '../app/usePanelOpen.ts';
import { usePreference } from '../config/usePreference.ts';
import { useI18n } from '../i18n/I18n.ts';
import {
  filterActivity,
  FILTERS,
  type ActivityFilter,
} from './activityFilters.ts';
import { Count, EventTime, LevelIcon } from './EventParts.tsx';
import { useEvents } from './useEvents.ts';

/** Below the office. Shows only what really happened. */
export function ActivityPanel() {
  const { t } = useI18n();
  const [open, setOpen] = usePanelOpen('activity');
  const [height, setHeight] = usePreference('activitySize');
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const activity = useEvents('activity');
  const shown = filterActivity(activity, filter);
  const onlySystem = activity.every(({ kind }) => kind === 'system');
  const label = open ? t.panels.activity.collapse : t.panels.activity.expand;
  return (
    <section
      className="activity-panel"
      aria-labelledby="activity-title"
      style={open ? { height } : undefined}
    >
      <div className="activity-header">
        <h2 id="activity-title">
          <Icon name="activity" />
          {t.panels.activity.title}
        </h2>
        {open && (
          <div className="filters" role="group" aria-label={t.activity.filter}>
            {FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={option === filter}
                onClick={() => {
                  setFilter(option);
                }}
              >
                {t.activity.filters[option]}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className="icon-button"
          aria-label={label}
          title={label}
          aria-expanded={open}
          aria-controls="activity"
          onClick={() => {
            setOpen(!open);
          }}
        >
          <Icon name={open ? 'chevron-down' : 'chevron-up'} />
        </button>
      </div>
      {/* Can be scrolled by keyboard, so it can also have the focus. */}
      <div
        id="activity"
        className="activity-body"
        role="region"
        aria-label={t.activity.list}
        tabIndex={0}
        hidden={!open}
      >
        {shown.length > 0 && (
          <ol>
            {shown.map(({ id, at, kind, level, event, count }) => (
              <li key={id}>
                <LevelIcon level={level} />
                <span>
                  {t.events[event]} <Count count={count} />
                </span>
                <span className="secondary kind">{t.activity.kinds[kind]}</span>
                <EventTime at={at} />
              </li>
            ))}
          </ol>
        )}
        {shown.length === 0 && (
          <p className="empty">{t.activity.empty[filter]}</p>
        )}
        {filter === 'all' && shown.length > 0 && onlySystem && (
          <p className="empty">{t.activity.noAgents}</p>
        )}
      </div>
      {open && (
        <ResizeHandle
          side="bottom"
          label={t.panels.activity.size}
          controls="activity"
          size={height}
          limits={PANEL_LIMITS.activity}
          onChange={setHeight}
        />
      )}
    </section>
  );
}
