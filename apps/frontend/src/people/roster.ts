import { INITIAL_TEAM, type Team } from '@office/shared';

/** A member of the team, as shown in the directory and the profile. */
export interface Person {
  id: string;
  name: string;
  role: string;
  department: string;
  /** Name of the character and the portrait. */
  avatarId: string;
  responsibilities: readonly string[];
  /** The owner, who is not an AI employee. */
  isCeo: boolean;
}

export interface PeopleGroup {
  id: string;
  name: string;
  people: readonly Person[];
}

/** The CEO, then every active department with its active employees. */
export function groupTeam({
  ceo,
  departments,
  employees,
}: Team): PeopleGroup[] {
  const leadership = {
    id: 'leadership',
    name: 'Leadership',
    people: [
      {
        id: ceo.id,
        name: ceo.displayName,
        role: ceo.role,
        department: 'Leadership',
        avatarId: ceo.avatarId,
        responsibilities: [],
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
          isCeo: false,
        })),
    }));
  return [leadership, ...others].filter(({ people }) => people.length > 0);
}

export const GROUPS: readonly PeopleGroup[] = groupTeam(INITIAL_TEAM);

const PEOPLE = GROUPS.flatMap(({ people }) => people);

export function findPerson(id: string | null): Person | undefined {
  return PEOPLE.find((person) => person.id === id);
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
