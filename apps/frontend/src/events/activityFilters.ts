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
