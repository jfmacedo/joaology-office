// The approved floor plan, in metres. X runs west to east and Z north to south,
// starting at the north-west corner. Sizes are measured between wall centres.
// Kept free of Three.js so the page can use it without the 3D code.

export const OFFICE_WIDTH = 39;
export const OFFICE_DEPTH = 31;

export type Side = 'north' | 'south' | 'east' | 'west';
export type WallStyle = 'glass' | 'amber-glass' | 'timber' | 'board' | 'metal';

export interface Rect {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface Entrance {
  side: Side;
  /** Position of the middle of the opening along the office X axis. */
  x: number;
  width: number;
}

export interface Room extends Rect {
  /** Stable ID, independent of the displayed name. */
  id: string;
  name: string;
  kind: 'department' | 'ceo' | 'shared' | 'system';
  /** Who works here, if the room belongs to someone. */
  occupant?: string;
  enclosed: boolean;
  entrances: readonly Entrance[];
  accent: string;
  floor: string;
  /** Sides that are not standard glass. */
  walls?: Partial<Record<Side, WallStyle>>;
  /** Floor areas reserved for desks, in office coordinates. */
  workstations?: readonly Rect[];
}

const DOOR_WIDTH = 2;

const door = (side: 'north' | 'south', x: number): Entrance => ({
  side,
  x,
  width: DOOR_WIDTH,
});

/** Two rows of two desk areas with a clear aisle leading from the door. */
const fourWorkstations = (roomX: number, roomZ: number): Rect[] =>
  [1, 3.8].flatMap((z) =>
    [1.4, 6.5].map((x) => ({
      x: roomX + x,
      z: roomZ + z,
      width: 2.6,
      depth: 2,
    })),
  );

export const ROOMS: readonly Room[] = [
  {
    id: 'meetings',
    name: 'Meeting & conference',
    kind: 'shared',
    ...{ x: 0, z: 0, width: 10, depth: 7 },
    enclosed: true,
    entrances: [door('south', 5)],
    accent: '#4f6d94',
    floor: '#ffffff',
  },
  {
    id: 'ceo-office',
    name: 'CEO office',
    kind: 'ceo',
    occupant: 'CEO (you)',
    ...{ x: 10, z: 0, width: 9, depth: 7 },
    enclosed: true,
    entrances: [door('south', 14.5)],
    accent: '#2f4858',
    floor: '#fbf7ee',
  },
  {
    id: 'finance',
    name: 'Finance',
    kind: 'department',
    occupant: 'Martin',
    ...{ x: 19, z: 0, width: 7, depth: 7 },
    enclosed: true,
    entrances: [door('south', 22.5)],
    accent: '#2e8b57',
    floor: '#f8fdf6',
  },
  {
    id: 'cybersecurity',
    name: 'Cybersecurity',
    kind: 'department',
    occupant: 'Alex',
    ...{ x: 26, z: 0, width: 7, depth: 7 },
    enclosed: true,
    entrances: [door('south', 29.5)],
    accent: '#c93c4a',
    floor: '#fff8f6',
  },
  {
    id: 'ai-core',
    name: 'AI Core & server',
    kind: 'system',
    ...{ x: 33, z: 0, width: 6, depth: 7 },
    enclosed: true,
    entrances: [door('south', 36)],
    accent: '#3a56cf',
    floor: '#f8faff',
  },
  {
    id: 'languages',
    name: 'Languages & library',
    kind: 'department',
    occupant: 'Charlotte',
    ...{ x: 0, z: 9, width: 8, depth: 6.5 },
    enclosed: true,
    entrances: [door('north', 4)],
    accent: '#d1a11f',
    floor: '#fffbea',
  },
  {
    id: 'operations',
    name: 'Operations',
    kind: 'department',
    occupant: 'Sophie',
    ...{ x: 8, z: 9, width: 6, depth: 6.5 },
    enclosed: true,
    entrances: [door('north', 11)],
    accent: '#3f7de0',
    floor: '#f6faff',
  },
  {
    id: 'development',
    name: 'Development',
    kind: 'department',
    occupant: 'Daniel',
    ...{ x: 18, z: 9, width: 10.5, depth: 6.5 },
    enclosed: true,
    entrances: [door('north', 23.25)],
    accent: '#6a55c8',
    floor: '#faf8ff',
    workstations: fourWorkstations(18, 9),
  },
  {
    id: 'research',
    name: 'Research',
    kind: 'department',
    occupant: 'Paul',
    ...{ x: 28.5, z: 9, width: 10.5, depth: 6.5 },
    enclosed: true,
    entrances: [door('north', 33.75)],
    accent: '#0f8f96',
    floor: '#f5fdfd',
    workstations: fourWorkstations(28.5, 9),
  },
  {
    id: 'education',
    name: 'Education',
    kind: 'department',
    occupant: 'Julia',
    ...{ x: 0, z: 15.5, width: 14, depth: 6.5 },
    enclosed: true,
    entrances: [door('south', 7)],
    accent: '#7c982e',
    floor: '#fdfff0',
  },
  {
    id: 'lounge-games',
    name: 'Lounge Games',
    kind: 'shared',
    ...{ x: 18, z: 15.5, width: 14, depth: 6.5 },
    enclosed: true,
    entrances: [door('south', 25)],
    accent: '#d9a22b',
    floor: '#ffc94d',
    walls: {
      north: 'timber',
      west: 'board',
      east: 'metal',
      south: 'amber-glass',
    },
  },
  {
    id: 'innovation-lab',
    name: 'Innovation lab',
    kind: 'shared',
    ...{ x: 32, z: 15.5, width: 7, depth: 6.5 },
    enclosed: false,
    entrances: [door('south', 35.5)],
    accent: '#e58530',
    floor: '#fffaee',
  },
  {
    id: 'cafe',
    name: 'Café & coffee station',
    kind: 'shared',
    ...{ x: 0, z: 24, width: 10, depth: 7 },
    enclosed: false,
    entrances: [door('north', 5)],
    accent: '#b98346',
    floor: '#fdf3e2',
  },
  {
    id: 'reception',
    name: 'Main entrance & reception',
    kind: 'shared',
    ...{ x: 10, z: 24, width: 15, depth: 7 },
    enclosed: false,
    // The south opening is the main entrance to the office.
    entrances: [door('north', 17.5), { side: 'south', x: 16, width: 2.8 }],
    accent: '#1f7a66',
    floor: '#ffffff',
  },
  {
    id: 'collaboration',
    name: 'Collaboration lounge',
    kind: 'shared',
    ...{ x: 25, z: 24, width: 14, depth: 7 },
    enclosed: false,
    entrances: [door('north', 32)],
    accent: '#8a4fa8',
    floor: '#f3fcdc',
  },
];

/** The highlighted walkway through the 4 m wide central passage. */
export const CENTRAL_WALKWAY: Rect = { x: 14.6, z: 7, width: 2.8, depth: 17 };

export interface Route {
  from: readonly [x: number, z: number];
  to: readonly [x: number, z: number];
}

const CORRIDORS = { north: 8, south: 23 } as const;

/** Marked circulation routes: two corridors, the central route and doors. */
export const ROUTES: readonly Route[] = [
  { from: [3, CORRIDORS.north], to: [36, CORRIDORS.north] },
  { from: [3, CORRIDORS.south], to: [36, CORRIDORS.south] },
  { from: [16, CORRIDORS.north], to: [16, OFFICE_DEPTH] },
  ...ROOMS.flatMap((room) =>
    room.entrances
      .map(({ side, x }) => ({ x, z: sideZ(room, side) }))
      .filter(({ z }) => z < OFFICE_DEPTH)
      .map(({ x, z }): Route => {
        const corridor =
          z < OFFICE_DEPTH / 2 ? CORRIDORS.north : CORRIDORS.south;
        return { from: [x, corridor], to: [x, z] };
      }),
  ),
];

/** Z position of the north or south edge of a room. */
export function sideZ(room: Rect, side: Side): number {
  return side === 'south' ? room.z + room.depth : room.z;
}
