import { describe, expect, it } from 'vitest';
import { hrefOf, NAVIGATION, PAGE_TITLES, pageFromHash } from './navigation.ts';

describe('navigation', () => {
  it('opens each existing page by its address', () => {
    for (const page of ['office', 'tasks', 'team', 'settings'] as const) {
      expect(pageFromHash(hrefOf(page))).toBe(page);
    }
  });

  it.each([
    '',
    '#',
    '#/',
    '#/calendar',
    '#/toString',
    '#/team/extra',
    '#/__proto__',
  ])('opens the office for %j', (hash) => {
    expect(pageFromHash(hash)).toBe('office');
  });

  it('links every existing page once', () => {
    const linked = NAVIGATION.flatMap((item) =>
      'page' in item ? [item.page] : [],
    );
    expect(linked.toSorted()).toEqual(Object.keys(PAGE_TITLES).toSorted());
  });
});
