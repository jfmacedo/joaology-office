import type { ActivityEntry, ActivityKind } from './eventStore.ts';

export const FILTERS = [
  'all',
  'tasks',
  'conversations',
  'meetings',
  'approvals',
  'system',
  'errors',
] as const;

export type ActivityFilter = (typeof FILTERS)[number];

export const FILTER_LABELS: Record<ActivityFilter, string> = {
  all: 'All',
  tasks: 'Tasks',
  conversations: 'Conversations',
  meetings: 'Meetings',
  approvals: 'Approvals',
  system: 'System',
  errors: 'Errors',
};

/** What is said when a filter finds nothing. */
export const EMPTY_TEXT: Record<ActivityFilter, string> = {
  all: 'Nothing has happened yet',
  tasks: 'No task activity yet',
  conversations: 'No conversations yet',
  meetings: 'No meetings yet',
  approvals: 'No approval requests yet',
  system: 'No system events yet',
  errors: 'No errors',
};

const KINDS: Partial<Record<ActivityFilter, ActivityKind>> = {
  tasks: 'task',
  conversations: 'conversation',
  meetings: 'meeting',
  approvals: 'approval',
  system: 'system',
};

export function filterActivity(
  entries: readonly ActivityEntry[],
  filter: ActivityFilter,
): readonly ActivityEntry[] {
  if (filter === 'all') return entries;
  if (filter === 'errors') {
    return entries.filter(({ level }) => level === 'error');
  }
  return entries.filter(({ kind }) => kind === KINDS[filter]);
}
