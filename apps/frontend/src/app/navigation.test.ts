import { describe, expect, it } from 'vitest';
import { hrefOf, NAVIGATION, pageFromHash, PAGES } from './navigation.ts';

describe('navigation', () => {
  it('opens each existing page by its address', () => {
    for (const page of PAGES) {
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
      item.planned ? [] : [item.id],
    );
    expect(linked.toSorted()).toEqual(PAGES.toSorted());
  });
});
