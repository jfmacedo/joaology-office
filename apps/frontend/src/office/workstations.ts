import type { Turn } from './furniture/placements.ts';
import { ROOMS } from './layout.ts';

/** A place where one person works. Employee profiles refer to it by ID. */
export interface Workstation {
  /** Stable ID, independent of who sits there. */
  id: string;
  roomId: string;
  /** Middle of the seat, in office coordinates. */
  x: number;
  z: number;
  /** Direction the seated person faces, as for furniture. */
  turn: Turn;
  /** Metres from the middle of the seat to the keyboard. */
  keyboard: number;
  /** Free floor next to the desk, where the person can stand. */
  standing: StandingPlace;
}

export interface StandingPlace {
  x: number;
  z: number;
  /** Direction the person faces, in degrees from south towards east. */
  heading: number;
}

type Seat = readonly [x: number, z: number, turn: Turn, keyboard?: number];
type Spot = readonly [x: number, z: number, heading: number];

/** Measured from the room's north-west corner, as for furniture. */
const PLACES: Record<string, readonly (readonly [Seat, Spot])[]> = {
  'ceo-office': [
    [
      [4.6, 2.05, 0, 0.81],
      [5.8, 1.7, 30],
    ],
  ],
  operations: [
    [
      [3, 3.3, 2],
      [1.9, 3.6, 40],
    ],
  ],
  finance: [
    [
      [4.9, 2.05, 0, 0.81],
      [6.1, 1.7, 25],
    ],
  ],
  education: [
    [
      [9.2, 2, 1],
      [8.9, 3.1, 40],
    ],
  ],
  cybersecurity: [
    [
      [3.55, 3.45, 2, 0.94],
      [3.8, 4.6, 35],
    ],
  ],
  languages: [
    [
      [6.65, 3.6, 1],
      [5.7, 4.1, 45],
    ],
  ],
  research: [
    [
      [7.7, 2.35, 2],
      [6.5, 2.7, 40],
    ],
    [
      [9.5, 2.35, 2],
      [8.4, 3.3, 40],
    ],
    [
      [7.7, 4.85, 2],
      [8.8, 5.1, 40],
    ],
    [
      [9.5, 4.85, 2],
      [9, 5.8, 40],
    ],
  ],
  development: [
    [
      [1.42, 2.3, 1],
      [1.2, 1.1, 45],
    ],
    [
      [3.78, 2.3, 3],
      [4.7, 2.8, 40],
    ],
    [
      [1.42, 5.1, 1],
      [1.4, 5.8, 40],
    ],
    [
      [3.78, 5.1, 3],
      [4.7, 5.6, 40],
    ],
  ],
};

export const WORKSTATIONS: readonly Workstation[] = ROOMS.flatMap((room) =>
  (PLACES[room.id] ?? []).map(
    ([[x, z, turn, keyboard = 0.64], spot], index) => ({
      id: `${room.id}-${index + 1}`,
      roomId: room.id,
      x: room.x + x,
      z: room.z + z,
      turn,
      keyboard,
      standing: {
        x: room.x + spot[0],
        z: room.z + spot[1],
        heading: spot[2],
      },
    }),
  ),
);
