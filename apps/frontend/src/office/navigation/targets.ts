// Where people can be sent. A foundation for later checkpoints: nothing sends
// anybody anywhere yet.

import { ROOMS } from '../layout.ts';
import { WORKSTATIONS, type StandingPlace } from '../workstations.ts';

export interface NavigationTarget {
  /** Stable ID: that of the workstation or of the room. */
  id: string;
  kind: 'workstation' | 'room';
  roomId: string;
  /** Free floor to stand on, far enough apart for one person each. */
  spots: readonly StandingPlace[];
}

type Spot = readonly [x: number, z: number, heading: number];

/** Measured from the room's north-west corner, as for furniture. */
const ROOM_SPOTS: Record<string, readonly Spot[]> = {
  // In front of the desk, beside the visitors' chairs.
  'ceo-office': [
    [4.6, 5.3, 180],
    [3.3, 5.6, 150],
    [5.9, 5.6, 210],
  ],
  // On three sides of the table, with a view of the screen on the west wall.
  meetings: [
    [8.6, 2.4, -90],
    [8.6, 3.8, -90],
    [7.4, 5.4, -120],
    [6.2, 5.4, -130],
    [5, 5.4, -140],
    [3.8, 5.4, -150],
    [2.6, 5.4, -160],
    [1.5, 3.1, 90],
  ],
  cafe: [
    [1.6, 2.6, -90],
    [1.6, 3.8, -90],
    [1.6, 5, -90],
    [4.4, 2.2, -90],
    [4.4, 4.3, -90],
    [7.1, 3.1, 0],
    [7.1, 6.3, 180],
  ],
  collaboration: [
    [2.4, 4.4, 180],
    [3.4, 4.4, 200],
    [5.2, 2.4, -90],
    [8.7, 2.4, 45],
    [8.7, 3.9, 90],
    [8.7, 5.4, 135],
    [13.2, 3.9, -90],
  ],
  'lounge-games': [
    [2.4, 6, 180],
    [5.2, 3, 180],
    [6.4, 3, 180],
    [5.8, 0.9, 0],
    [9.2, 3.3, 90],
    [13, 3.3, -90],
    [11.1, 5.3, 180],
  ],
  reception: [
    [10.9, 4.5, 180],
    [12.1, 4.5, 180],
    [6.6, 4.6, 45],
    [6.6, 2, 45],
    [3.7, 3.2, -90],
    [8.6, 2, 90],
    [8.6, 4.6, 90],
  ],
  'innovation-lab': [
    [1.6, 1.9, 90],
    [1.6, 3.8, 90],
    [5.2, 1.9, -90],
    [5.2, 3.8, -90],
    [2.6, 5.6, 180],
    [3.8, 5.6, 180],
    [5, 5.6, 200],
  ],
};

export const NAVIGATION_TARGETS: readonly NavigationTarget[] = [
  ...WORKSTATIONS.map(({ id, roomId, standing }): NavigationTarget => ({
    id,
    kind: 'workstation',
    roomId,
    spots: [standing],
  })),
  ...ROOMS.flatMap((room): NavigationTarget[] => {
    const spots = ROOM_SPOTS[room.id];
    if (!spots) return [];
    return [
      {
        id: room.id,
        kind: 'room',
        roomId: room.id,
        spots: spots.map(([x, z, heading]) => ({
          x: room.x + x,
          z: room.z + z,
          heading,
        })),
      },
    ];
  }),
];
