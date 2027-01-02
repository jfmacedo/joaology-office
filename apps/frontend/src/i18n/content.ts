import { INITIAL_TEAM, type Team } from '@office/shared';
import { factsOf } from '@office/shared/office/furniture.ts';
import type { Room } from '@office/shared/office/layout.ts';
import type { Locale } from './locales.ts';
import { ptBRContent } from './pt-BR.content.ts';

/** Texts of the team and the rooms, by their stable IDs. Never names. */
export interface Content {
  departments: Record<string, { name: string; description: string }>;
  people: Record<string, { role: string; responsibilities: readonly string[] }>;
  rooms: Record<string, string>;
  /** By asset. */
  furniture: Record<string, string>;
}

/** English is the original in the team data and the floor plan. */
export const CONTENT: Partial<Record<Locale, Content>> = {
  'pt-BR': ptBRContent,
};

/** The same team with translated texts. What has none keeps its original. */
export function localiseTeam(team: Team, content: Content | undefined): Team {
  if (!content) return team;
  const { departments, people } = content;
  return {
    ceo: { ...team.ceo, role: people[team.ceo.id]?.role ?? team.ceo.role },
    departments: team.departments.map((one) => ({
      ...one,
      ...departments[one.id],
    })),
    employees: team.employees.map((one) => ({ ...one, ...people[one.id] })),
  };
}

export function teamIn(locale: Locale): Team {
  return localiseTeam(INITIAL_TEAM, CONTENT[locale]);
}

export function roomName({ id, name }: Room, locale: Locale): string {
  return CONTENT[locale]?.rooms[id] ?? name;
}

export const furnitureName = (asset: string, locale: Locale): string =>
  CONTENT[locale]?.furniture[asset] ?? factsOf(asset).name;
