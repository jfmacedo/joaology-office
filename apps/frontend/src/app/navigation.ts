import type { IconName } from './Icon.tsx';

/** Pages that exist. Everything else in the navigation is only planned. */
export const PAGES = ['office', 'tasks', 'team', 'settings'] as const;
export type PageId = (typeof PAGES)[number];

type PlannedId =
  | 'dashboard'
  | 'conversations'
  | 'meetings'
  | 'calendar'
  | 'recruitment'
  | 'files'
  | 'reports'
  | 'build';

/** The names are translated, by the same IDs. */
export type NavigationItem = { icon: IconName } & (
  { id: PageId; planned?: never } | { id: PlannedId; planned: true }
);

export const NAVIGATION: readonly NavigationItem[] = [
  { id: 'office', icon: 'office' },
  { id: 'dashboard', icon: 'chart', planned: true },
  { id: 'team', icon: 'people' },
  { id: 'tasks', icon: 'check-box' },
  { id: 'conversations', icon: 'chat', planned: true },
  { id: 'meetings', icon: 'camera', planned: true },
  { id: 'calendar', icon: 'calendar', planned: true },
  { id: 'recruitment', icon: 'person-plus', planned: true },
  { id: 'files', icon: 'folder', planned: true },
  { id: 'reports', icon: 'document', planned: true },
  { id: 'build', icon: 'cube', planned: true },
  { id: 'settings', icon: 'gear' },
];

export function hrefOf(page: PageId): string {
  return `#/${page}`;
}

/** The page of an address such as #/team. Unknown addresses open the office. */
export function pageFromHash(hash: string): PageId {
  const name = hash.replace(/^#\/?/, '');
  return PAGES.find((page) => page === name) ?? 'office';
}
