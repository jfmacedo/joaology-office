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
}

/** Seats measured from the room's north-west corner, as for furniture. */
const SEATS: Record<string, readonly (readonly [number, number, Turn])[]> = {
  'ceo-office': [[4.6, 2.05, 0]],
  operations: [[3, 3.3, 2]],
  finance: [[4.9, 2.05, 0]],
  education: [[9.2, 2, 1]],
  cybersecurity: [[3.55, 3.45, 2]],
  languages: [[6.65, 3.6, 1]],
  research: [
    [7.7, 2.35, 2],
    [9.5, 2.35, 2],
    [7.7, 4.85, 2],
    [9.5, 4.85, 2],
  ],
  development: [
    [1.42, 2.3, 1],
    [3.78, 2.3, 3],
    [1.42, 5.1, 1],
    [3.78, 5.1, 3],
  ],
};

export const WORKSTATIONS: readonly Workstation[] = ROOMS.flatMap((room) =>
  (SEATS[room.id] ?? []).map(([x, z, turn], index) => ({
    id: `${room.id}-${index + 1}`,
    roomId: room.id,
    x: room.x + x,
    z: room.z + z,
    turn,
  })),
);
