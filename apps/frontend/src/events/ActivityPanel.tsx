import { fileNameOf } from '@office/shared';
import { useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { PANEL_LIMITS } from '../app/panelSize.ts';
import { ResizeHandle } from '../app/ResizeHandle.tsx';
import { usePanelOpen } from '../app/usePanelOpen.ts';
import { usePreference } from '../config/usePreference.ts';
import { useFileState } from '../files/fileStore.ts';
import { useMeetingState } from '../meetings/meetingStore.ts';
import { meetingProblemText } from '../meetings/meetingText.ts';
import { QueueBar } from '../live/QueueBar.tsx';
import { findPerson } from '../people/roster.ts';
import { useI18n } from '../i18n/I18n.ts';
import { taskProblemText } from '../tasks/TaskParts.tsx';
import { useTaskState } from '../tasks/taskStore.ts';
import {
  filterActivity,
  FILTERS,
  type ActivityFilter,
} from './activityFilters.ts';
import { Count, EventTime, LevelIcon } from './EventParts.tsx';
import type { ActivityEntry } from './eventStore.ts';
import { useEvents } from './useEvents.ts';

function EventText({ entry }: { entry: ActivityEntry }) {
  const { t, locale } = useI18n();
  const { tasks } = useTaskState();
  const { list } = useFileState();
  const { meetings } = useMeetingState();
  if ('fileId' in entry) {
    const file = list?.files.find(({ id }) => id === entry.fileId);
    return t.fileEvents[entry.event](
      file ? t.tasks.named(fileNameOf(file.path)) : t.files.unnamed,
    );
  }
  if ('ownerId' in entry) {
    const { event, ownerId } = entry;
    return t.memoryEvents[event](
      ownerId === null
        ? t.memories.shared
        : (findPerson(ownerId, locale)?.name ?? ''),
    );
  }
  if (entry.agentId === undefined) return t.events[entry.event];
  const name = findPerson(entry.agentId, locale)?.name ?? '';
  if ('meetingId' in entry) {
    const { meetingId, event, problem } = entry;
    const title = meetings?.get(meetingId)?.title;
    const text = t.meetingEvents[event](
      name,
      title ? t.meetings.named(title) : t.meetings.unnamed,
    );
    const reason = meetingProblemText(t, problem);
    return reason ? `${text} ${reason}` : text;
  }
  if ('taskId' in entry) {
    const { taskId, event, problem } = entry;
    const title = tasks?.get(taskId)?.title;
    const text = t.taskEvents[event](
      name,
      title ? t.tasks.named(title) : t.tasks.unnamed,
    );
    const reason = taskProblemText(t, { state: 'failed', problem });
    return reason ? `${text} ${reason}` : text;
  }
  const { event } = entry;
  const text = t.agentEvents[event](name);
  if ('test' in entry) {
    if (!entry.test) return text;
    return (
      <>
        <span className="demo-tag">{t.supervision.test}</span> {text}
      </>
    );
  }
  const { problem } = entry;
  if (!problem) return text;
  const reason =
    problem === 'unavailable' ? t.queue.unavailable : t.chat.problems[problem];
  return `${text} ${reason}`;
}

/** Below the office. Shows only what really happened. */
export function ActivityPanel() {
  const { t } = useI18n();
  const [open, setOpen] = usePanelOpen('activity');
  const [height, setHeight] = usePreference('activitySize');
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const activity = useEvents('activity');
  const shown = filterActivity(activity, filter);
  const onlySystem = activity.every(
    ({ kind }) => kind === 'system' || kind === 'file' || kind === 'memory',
  );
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
      {open && <QueueBar />}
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
            {shown.map((entry) => {
              const { id, at, kind, level, count } = entry;
              return (
                <li key={id}>
                  <LevelIcon level={level} />
                  <span>
                    <EventText entry={entry} /> <Count count={count} />
                  </span>
                  <span className="secondary kind">
                    {t.activity.kinds[kind]}
                  </span>
                  <EventTime at={at} />
                </li>
              );
            })}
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
