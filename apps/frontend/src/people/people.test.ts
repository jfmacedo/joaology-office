import { INITIAL_TEAM } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AVATARS } from '../office/people/avatars.ts';
import { EmployeeDirectory } from './EmployeeDirectory.tsx';
import { EmployeeProfile } from './EmployeeProfile.tsx';
import { portraitUrl } from './Portrait.tsx';
import { findPerson, groupTeam, GROUPS, searchGroups } from './roster.ts';

const escaped = (text: string) => text.replaceAll('&', '&amp;');
const names = (query: string) =>
  searchGroups(GROUPS['en-GB'], query).flatMap(({ people }) =>
    people.map(({ name }) => name),
  );

describe('roster', () => {
  it('has the same people as the 3D office', () => {
    const ids = GROUPS['en-GB'].flatMap(({ people }) =>
      people.map(({ id }) => id),
    );
    expect(ids).toHaveLength(8);
    expect(ids.toSorted()).toEqual(
      AVATARS.map(({ personId }) => personId).toSorted(),
    );
  });

  it('groups by the departments of the team data', () => {
    for (const { id, displayName, departmentId } of INITIAL_TEAM.employees) {
      const group = GROUPS['en-GB'].find(({ people }) =>
        people.some((person) => person.id === id),
      );
      expect(group?.id, displayName).toBe(departmentId);
    }
  });

  it('leaves out inactive people and empty departments', () => {
    const [first, ...others] = INITIAL_TEAM.employees;
    const employees = [{ ...first!, active: false }, ...others];
    const groups = groupTeam({ ...INITIAL_TEAM, employees }, 'Leadership');
    expect(groups.map(({ id }) => id)).not.toContain(first!.departmentId);
  });

  it('has both portraits of everyone', () => {
    for (const { displayName, model } of AVATARS) {
      expect(portraitUrl(model, true), displayName).toBeTruthy();
      expect(portraitUrl(model, false), displayName).toBeTruthy();
    }
  });
});

describe('search', () => {
  it.each([
    ['', 8],
    ['   ', 8],
    ['nobody at all', 0],
    ['(', 0],
  ])('finds as many people as expected for %j', (query, count) => {
    expect(names(query)).toHaveLength(count);
  });

  it('finds names without their accents, titles and departments', () => {
    expect(names('joao')).toEqual(['João Macedo']);
    expect(names('ANALYST')).toEqual(['Will', 'Paul']);
    expect(names('cultural')).toEqual(['Charlotte']);
    expect(names('research paul')).toEqual(['Paul']);
  });

  it('searches the titles and departments of the shown language', () => {
    const found = (query: string) =>
      searchGroups(GROUPS['pt-BR'], query).flatMap(({ people }) =>
        people.map(({ name }) => name),
      );
    expect(found('financas')).toEqual(['Will']);
    expect(found('finance')).toEqual([]);
    expect(found('joao')).toEqual(['João Macedo']);
  });
});

describe('directory', () => {
  it('marks only the selected person', () => {
    const markup = renderToStaticMarkup(
      createElement(EmployeeDirectory, {
        selectedId: 'agent-01',
        onSelect: () => undefined,
      }),
    );
    expect(markup.match(/class="person"/g)).toHaveLength(8);
    expect(markup.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
});

describe('profile', () => {
  const render = (selectedId: string | null) =>
    renderToStaticMarkup(
      createElement(EmployeeProfile, {
        selectedId,
        followed: false,
        onFollow: () => {},
      }),
    );

  it('says what to do when nobody is selected', () => {
    expect(render(null)).toContain('Select someone');
    expect(render('unknown')).toContain('Select someone');
  });

  it.each(INITIAL_TEAM.employees)(
    'shows the approved profile of $displayName and nothing invented',
    ({ id, displayName, role, departmentId, responsibilities }) => {
      const markup = render(id);
      expect(findPerson(id, 'en-GB')?.name).toBe(displayName);
      const department = INITIAL_TEAM.departments.find(
        (one) => one.id === departmentId,
      )!.name;
      for (const text of [displayName, role, department, ...responsibilities]) {
        expect(markup).toContain(escaped(text));
      }
      const values = [...markup.matchAll(/<dd[^>]*>(.*?)<\/dd>/g)].map(
        ([, value = '']) => value.replaceAll(/<[^>]+>/g, ''),
      );
      expect(new Set(values)).toEqual(new Set(['—Not available yet']));
      // The two views, the conversation, the tasks, the files and the memories work. The rest is only planned.
      const works = [...markup.matchAll(/<button(.*?)<\/button>/g)]
        .map(([, button = '']) => button)
        .filter((button) => !button.includes('aria-disabled="true"'))
        .map((button) =>
          button.replace(/^[^>]*>/, '').replaceAll(/<[^>]+>/g, ''),
        );
      expect(works).toEqual([
        'Profile',
        'Conversation',
        'Start conversation',
        'Assign task',
        'Task history',
        'Files',
        'Memories',
        'Employee settings',
        'Performance',
        'Locate employee',
        'New meeting',
      ]);
    },
  );

  it('offers no AI actions for the CEO', () => {
    const markup = render('ceo');
    expect(markup).toContain('João Macedo (you)');
    expect(markup).not.toContain('<button');
  });
});
