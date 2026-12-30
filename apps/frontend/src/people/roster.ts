import type { Team } from '@office/shared';
import { teamIn } from '../i18n/content.ts';
import { I18N } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';

/** A member of the team, as shown in the directory and the profile. */
export interface Person {
  id: string;
  name: string;
  role: string;
  department: string;
  /** Name of the character and the portrait. */
  avatarId: string;
  responsibilities: readonly string[];
  /** Languages to learn with this person, as ISO 639 codes. */
  teaches: readonly string[];
  /** The owner, who is not an AI employee. */
  isCeo: boolean;
}

export interface PeopleGroup {
  id: string;
  name: string;
  people: readonly Person[];
}

/** The CEO, then every active department with its active employees. */
export function groupTeam(
  { ceo, departments, employees }: Team,
  leadershipName: string,
): PeopleGroup[] {
  const leadership = {
    id: 'leadership',
    name: leadershipName,
    people: [
      {
        id: ceo.id,
        name: ceo.displayName,
        role: ceo.role,
        department: leadershipName,
        avatarId: ceo.avatarId,
        responsibilities: [],
        teaches: [],
        isCeo: true,
      },
    ],
  };
  const others = departments
    .filter(({ active }) => active)
    .map(({ id, name }) => ({
      id,
      name,
      people: employees
        .filter((one) => one.active && one.departmentId === id)
        .map((one) => ({
          id: one.id,
          name: one.displayName,
          role: one.role,
          department: name,
          avatarId: one.avatarId,
          responsibilities: one.responsibilities,
          teaches: one.teaches ?? [],
          isCeo: false,
        })),
    }));
  return [leadership, ...others].filter(({ people }) => people.length > 0);
}

const groupsIn = (locale: Locale) =>
  groupTeam(teamIn(locale), I18N[locale].t.people.leadership);

/** Everyone, with their texts in each language. */
export const GROUPS: Record<Locale, readonly PeopleGroup[]> = {
  'en-GB': groupsIn('en-GB'),
  'pt-BR': groupsIn('pt-BR'),
};

export function findPerson(
  id: string | null,
  locale: Locale,
): Person | undefined {
  return GROUPS[locale]
    .flatMap(({ people }) => people)
    .find((person) => person.id === id);
}

/** Ignores case and accents, so "joao" finds João. */
function simplified(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/\p{Mark}/gu, '')
    .toLowerCase();
}

/** Everyone whose name, title or department contains every word. */
export function searchGroups(
  groups: readonly PeopleGroup[],
  query: string,
): PeopleGroup[] {
  const words = simplified(query).split(/\s+/).filter(Boolean);
  return groups
    .map((group) => ({
      ...group,
      people: group.people.filter(({ name, role, department }) => {
        const text = simplified(`${name} ${role} ${department}`);
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter(({ people }) => people.length > 0);
}
