import { useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { ResizeHandle } from '../app/ResizeHandle.tsx';
import {
  EMPTY_TEXT,
  filterActivity,
  FILTER_LABELS,
  FILTERS,
  type ActivityFilter,
} from './activityFilters.ts';
import { Count, EventTime, LevelIcon } from './EventParts.tsx';
import { useEvents } from './useEvents.ts';

const LIMITS = { min: 112, max: 420, start: 152 };

/** Below the office. Shows only what really happened. */
export function ActivityPanel({ startOpen }: { startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [height, setHeight] = useState(LIMITS.start);
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const activity = useEvents('activity');
  const shown = filterActivity(activity, filter);
  const onlySystem = activity.every(({ kind }) => kind === 'system');
  const label = `${open ? 'Collapse' : 'Expand'} activity`;
  return (
    <section
      className="activity-panel"
      aria-labelledby="activity-title"
      style={open ? { height } : undefined}
    >
      <div className="activity-header">
        <h2 id="activity-title">
          <Icon name="activity" />
          Activity
        </h2>
        {open && (
          <div className="filters" role="group" aria-label="Filter activity">
            {FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={option === filter}
                onClick={() => {
                  setFilter(option);
                }}
              >
                {FILTER_LABELS[option]}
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
        aria-label="Activity list"
        tabIndex={0}
        hidden={!open}
      >
        {shown.length > 0 && (
          <ol>
            {shown.map(({ id, at, kind, level, text, count }) => (
              <li key={id}>
                <LevelIcon level={level} />
                <span>
                  {text} <Count count={count} />
                </span>
                <span className="secondary kind">{kind}</span>
                <EventTime at={at} />
              </li>
            ))}
          </ol>
        )}
        {shown.length === 0 && <p className="empty">{EMPTY_TEXT[filter]}</p>}
        {filter === 'all' && shown.length > 0 && onlySystem && (
          <p className="empty">No agent activity yet. AI is not connected.</p>
        )}
      </div>
      {open && (
        <ResizeHandle
          side="bottom"
          label="Height of activity"
          controls="activity"
          size={height}
          limits={LIMITS}
          onChange={setHeight}
        />
      )}
    </section>
  );
}
