import { INITIAL_TEAM } from '@office/shared';
import { roomName } from '../i18n/content.ts';
import type { Locale } from '../i18n/locales.ts';
import { ROOMS } from './layout.ts';
import { WORKSTATIONS } from './workstations.ts';

/** Where an employee works, as text. Needs no 3D view. */
export function deskOf(
  personId: string,
  locale: Locale,
): { name: string; room: string } | undefined {
  const person = INITIAL_TEAM.employees.find(({ id }) => id === personId);
  const desk = WORKSTATIONS.find(({ id }) => id === person?.workstationId);
  const room = ROOMS.find(({ id }) => id === desk?.roomId);
  return person && room
    ? { name: person.displayName, room: roomName(room, locale) }
    : undefined;
}
