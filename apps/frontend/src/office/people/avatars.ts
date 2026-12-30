// Who stands where in the office. Kept free of Three.js, so the page can list
// the team without the 3D code.

import { INITIAL_TEAM, type Team } from '@office/shared';
import { ROOMS } from '../layout.ts';
import { WORKSTATIONS, type StandingPlace } from '../workstations.ts';

export interface Avatar {
  personId: string;
  displayName: string;
  role: string;
  /** Empty for the CEO, who belongs to no department. */
  department: string;
  /** Name of the character in the character file. */
  model: string;
  /** True only for the CEO, who is moved by the owner and never by the AI. */
  controlledByOwner: boolean;
  place: StandingPlace;
  accent: string;
}

/** Everyone to show: the CEO first, then the active employees. */
export function officeAvatars(team: Team): Avatar[] {
  const people = [team.ceo, ...team.employees.filter(({ active }) => active)];
  return people.map((person) => {
    const { workstationId } = person;
    const workstation = WORKSTATIONS.find(({ id }) => id === workstationId);
    const room = ROOMS.find(({ id }) => id === workstation?.roomId);
    if (!workstation || !room) {
      throw new Error(`Unknown workstation: ${workstationId}`);
    }
    const department =
      person.kind === 'agent'
        ? team.departments.find(({ id }) => id === person.departmentId)
        : undefined;
    return {
      personId: person.id,
      displayName: person.displayName,
      role: person.role,
      department: department?.name ?? '',
      model: person.avatarId,
      controlledByOwner: person.kind === 'human',
      place: workstation.standing,
      accent: room.accent,
    };
  });
}

export const AVATARS: readonly Avatar[] = officeAvatars(INITIAL_TEAM);

/** Where someone is now. Only the CEO moves; everyone else stays in place. */
export function currentPlace(avatar: Avatar, ceo: StandingPlace) {
  return avatar.controlledByOwner ? ceo : avatar.place;
}
