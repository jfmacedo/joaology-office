import { INITIAL_TEAM } from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import page from '../../index.html?raw';
import { ROOMS } from '../office/layout.ts';
import { TeamPage } from '../pages/TeamPage.tsx';
import { CONTENT, localiseTeam, roomName, teamIn } from './content.ts';
import { enGB } from './en-GB.ts';
import { createFormat } from './format.ts';
import { I18N, I18nContext } from './I18n.ts';
import {
  DEFAULT_LOCALE,
  isLocale,
  loadLocale,
  LOCALES,
  saveLocale,
} from './locales.ts';
import { ptBR } from './pt-BR.ts';

/** Every text by its place, such as "tasks.states.draft". */
function textsOf(messages: object, path = ''): Map<string, string> {
  const texts = new Map<string, string>();
  for (const [key, value] of Object.entries(messages) as [string, unknown][]) {
    const place = path ? `${path}.${key}` : key;
    if (typeof value === 'function') {
      const build = value as (...values: string[]) => string;
      texts.set(place, build('<1>', ...(build.length > 1 ? ['<2>'] : [])));
    } else if (typeof value === 'object' && value !== null) {
      for (const entry of textsOf(value, place)) texts.set(...entry);
    } else {
      texts.set(place, String(value));
    }
  }
  return texts;
}

const english = textsOf(enGB);
const TRANSLATED = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);
/** Rightly the same in Portuguese. */
const SAME = ['demo', 'help.mouse'];

describe.each(TRANSLATED)('interface texts in %s', (locale) => {
  const texts = textsOf(I18N[locale].t);

  it('has exactly the same keys as English', () => {
    expect([...texts.keys()].toSorted()).toEqual(
      [...english.keys()].toSorted(),
    );
  });

  it('has no empty or forgotten texts', () => {
    for (const [place, text] of texts) {
      expect(text.trim(), place).not.toBe('');
      if (!SAME.includes(place)) {
        expect(text, place).not.toBe(english.get(place));
      }
    }
  });

  it('uses every value that English uses', () => {
    for (const [place, text] of english) {
      const values = (one = '') => (one.match(/<\d>/g) ?? []).toSorted();
      expect(values(texts.get(place)), place).toEqual(values(text));
    }
  });
});

describe.each(TRANSLATED)('team and rooms in %s', (locale) => {
  const { departments, people, rooms } = CONTENT[locale]!;
  const { ceo, employees, departments: originals } = INITIAL_TEAM;

  it('covers everyone, every department and every room, and nothing else', () => {
    const ids = (list: readonly { id: string }[]) =>
      list.map(({ id }) => id).toSorted();
    expect(Object.keys(departments).toSorted()).toEqual(ids(originals));
    expect(Object.keys(people).toSorted()).toEqual(ids([ceo, ...employees]));
    expect(Object.keys(rooms).toSorted()).toEqual(ids(ROOMS));
  });

  it('translates every responsibility', () => {
    for (const { id, responsibilities } of employees) {
      const translated = people[id]!.responsibilities;
      expect(translated, id).toHaveLength(responsibilities.length);
      for (const text of translated) {
        expect(text.trim(), id).not.toBe('');
        expect(responsibilities, id).not.toContain(text);
      }
    }
  });

  it('changes only texts, never names or IDs', () => {
    const team = teamIn(locale);
    const identity = ({ ceo, departments, employees }: typeof team) => [
      departments.map(({ id, active }) => [id, active]),
      [ceo, ...employees].map(
        ({ id, displayName, workstationId, avatarId }) => [
          id,
          displayName,
          workstationId,
          avatarId,
        ],
      ),
      employees.map(({ departmentId, active }) => [departmentId, active]),
    ];
    expect(identity(team)).toEqual(identity(INITIAL_TEAM));
  });
});

describe('missing translations', () => {
  it('keep the original text, for example for someone new', () => {
    const [first] = INITIAL_TEAM.employees;
    const added = { ...first!, id: 'agent-99', role: 'New role' };
    const team = { ...INITIAL_TEAM, employees: [added] };
    expect(localiseTeam(team, CONTENT['pt-BR']).employees[0]).toEqual(added);
    expect(roomName({ ...ROOMS[0]!, id: 'new', name: 'New' }, 'pt-BR')).toBe(
      'New',
    );
  });
});

describe('language choice', () => {
  function memoryStorage(): Storage {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    } as unknown as Storage;
  }

  it('starts in English, also in the page itself', () => {
    expect(DEFAULT_LOCALE).toBe('en-GB');
    expect(page).toContain(`lang="${DEFAULT_LOCALE}"`);
    expect(loadLocale(memoryStorage)).toBe('en-GB');
  });

  it.each(LOCALES)('remembers %s', (locale) => {
    const storage = memoryStorage();
    saveLocale(locale, () => storage);
    expect(loadLocale(() => storage)).toBe(locale);
  });

  it('ignores unknown saved values and blocked storage', () => {
    const storage = memoryStorage();
    storage.setItem('office.language', '__proto__');
    expect(loadLocale(() => storage)).toBe('en-GB');
    expect(isLocale('pt')).toBe(false);
    const blocked = (): Storage => {
      throw new Error('blocked');
    };
    expect(loadLocale(blocked)).toBe('en-GB');
    expect(() => {
      saveLocale('pt-BR', blocked);
    }).not.toThrow();
  });
});

describe('formats', () => {
  const date = new Date('2026-12-30T21:05:09Z');

  it('writes numbers, dates and times as usual in each country', () => {
    const british = createFormat('en-GB', 'UTC');
    const brazilian = createFormat('pt-BR', 'UTC');
    expect(british.number(1234.5)).toBe('1,234.5');
    expect(brazilian.number(1234.5)).toBe('1.234,5');
    expect(british.time(date)).toBe('21:05:09');
    expect(brazilian.time(date)).toBe('21:05:09');
    expect(british.dateTime(date)).toContain('30 December 2026');
    expect(brazilian.dateTime(date)).toContain('30 de dezembro de 2026');
  });

  it('uses the time zone', () => {
    expect(createFormat('pt-BR', 'America/Sao_Paulo').time(date)).toBe(
      '18:05:09',
    );
  });
});

it('shows a page in the chosen language', () => {
  const markup = renderToStaticMarkup(
    createElement(
      I18nContext,
      { value: I18N['pt-BR'] },
      createElement(TeamPage),
    ),
  );
  for (const text of [
    ptBR.team.note,
    'Analista de finanças',
    'Sala do CEO',
    'João Macedo (você)',
  ]) {
    expect(markup).toContain(text);
  }
  expect(markup).not.toContain('Financial Analyst');
});
