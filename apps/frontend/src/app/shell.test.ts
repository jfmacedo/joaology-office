import { INITIAL_TEAM } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { enGB } from '../i18n/en-GB.ts';
import { ROOMS } from '../office/layout.ts';
import { TeamPage } from '../pages/TeamPage.tsx';
import { Indicators } from './Indicators.tsx';
import { NAVIGATION } from './navigation.ts';
import { Sidebar } from './Sidebar.tsx';

const escaped = (text: string) => text.replaceAll('&', '&amp;');

describe('sidebar', () => {
  const markup = renderToStaticMarkup(
    createElement(Sidebar, { page: 'team', startExpanded: true }),
  );

  it('marks only the current page', () => {
    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).toMatch(/href="#\/team"[^>]*aria-current="page"/);
  });

  it('never links to something that is only planned', () => {
    const planned = NAVIGATION.filter((item) => item.planned);
    expect(markup.match(/<a /g)).toHaveLength(
      NAVIGATION.length - planned.length,
    );
    for (const { id } of planned) {
      expect(markup).toContain(
        `aria-disabled="true" aria-label="${enGB.navigation[id]}, planned"`,
      );
    }
  });
});

describe('indicators', () => {
  it('shows the real team size and no other number', () => {
    const markup = renderToStaticMarkup(createElement(Indicators));
    const values = [...markup.matchAll(/<dd>(.*?)<\/dd>/g)].map(
      ([, value = '']) => value.replaceAll(/<[^>]+>/g, ''),
    );
    expect(values[0]).toBe('8: 7 employees and the CEO');
    expect(new Set(values.slice(1))).toEqual(new Set(['—Not available yet']));
  });
});

describe('team page', () => {
  it('lists everyone, their work and every room without the 3D view', () => {
    const markup = renderToStaticMarkup(createElement(TeamPage));
    const { ceo, departments, employees } = INITIAL_TEAM;
    for (const text of [
      ceo.displayName,
      ...departments.map(({ name }) => name),
      ...employees.flatMap((one) => [
        one.displayName,
        one.role,
        ...one.responsibilities,
      ]),
      ...ROOMS.map(({ name }) => name),
    ]) {
      expect(markup).toContain(escaped(text));
    }
  });
});
