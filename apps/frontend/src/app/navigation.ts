import type { IconName } from './Icon.tsx';

/** Pages that exist. Everything else in the navigation is only planned. */
export const PAGE_TITLES = {
  office: 'Office View',
  tasks: 'Task Manager',
  team: 'Team',
  settings: 'Settings',
} as const;

export type PageId = keyof typeof PAGE_TITLES;

export type NavigationItem = { label: string; icon: IconName } & (
  { page: PageId } | { planned: true }
);

export const NAVIGATION: readonly NavigationItem[] = [
  { label: PAGE_TITLES.office, icon: 'office', page: 'office' },
  { label: 'CEO Dashboard', icon: 'chart', planned: true },
  { label: PAGE_TITLES.team, icon: 'people', page: 'team' },
  { label: PAGE_TITLES.tasks, icon: 'check-box', page: 'tasks' },
  { label: 'Conversations', icon: 'chat', planned: true },
  { label: 'Meetings', icon: 'camera', planned: true },
  { label: 'Calendar', icon: 'calendar', planned: true },
  { label: 'Recruitment', icon: 'person-plus', planned: true },
  { label: 'Files', icon: 'folder', planned: true },
  { label: 'Reports', icon: 'document', planned: true },
  { label: 'Build Mode', icon: 'cube', planned: true },
  { label: PAGE_TITLES.settings, icon: 'gear', page: 'settings' },
];

export function hrefOf(page: PageId): string {
  return `#/${page}`;
}

/** The page of an address such as #/team. Unknown addresses open the office. */
export function pageFromHash(hash: string): PageId {
  const name = hash.replace(/^#\/?/, '');
  return Object.hasOwn(PAGE_TITLES, name) ? (name as PageId) : 'office';
}
