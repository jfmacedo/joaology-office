// The approved floor plan, in metres. X runs west to east and Z north to south,
// starting at the north-west corner. Sizes are measured between wall centres.
// Kept free of Three.js so the page can use it without the 3D code.

export const OFFICE_WIDTH = 39;
export const OFFICE_DEPTH = 31;

export type Side = 'north' | 'south' | 'east' | 'west';

/** The look of a room. It never affects sizes, entrances or routes. */
export interface Finish {
  /** Colour of the solid walls on the room's side. */
  wall: string;
  /** Skirting along the solid walls. */
  trim: string;
  /** Wooden slats over the solid walls. */
  slats?: string;
  /** Frame of the glass front, if not the standard dark one. */
  frame?: string;
  floor: string;
  floorPattern?: 'planks' | 'tiles';
  /** Walls that differ from the rest, by their side of the room. */
  feature?: Partial<Record<Side, { wall: string; slats?: string }>>;
}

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
  /** The department that works here. The team data lists its employees. */
  departmentId?: string;
  enclosed: boolean;
  entrances: readonly Entrance[];
  accent: string;
  finish: Finish;
  /** Where the label floats, if the middle of the room is not suitable. */
  label?: { x: number; z: number };
  /**
   * Panoramic windows in the exterior walls, measured from the room's north or
   * west end. Exterior walls without windows are solid.
   */
  windows?: Partial<Record<Side, readonly (readonly [number, number])[]>>;
  /** Floor areas reserved for one person each, in office coordinates. */
  workstations?: readonly Rect[];
}

const DOOR_WIDTH = 2;

const door = (side: 'north' | 'south', x: number): Entrance => ({
  side,
  x,
  width: DOOR_WIDTH,
});

/** Two rows of two places, each with room for a chair and part of a desk. */
const fourWorkstations = (
  roomX: number,
  xs: readonly number[],
  zs: readonly number[],
  width: number,
  depth: number,
): Rect[] =>
  zs.flatMap((z) =>
    xs.map((x) => ({ x: roomX + x - width / 2, z: 9 + z, width, depth })),
  );

export const ROOMS: readonly Room[] = [
  {
    id: 'meetings',
    name: 'Meeting & conference',
    kind: 'shared',
    ...{ x: 0, z: 0, width: 10, depth: 7 },
    enclosed: true,
    entrances: [door('south', 5)],
    accent: '#7a3b55',
    finish: {
      wall: '#e4d6c3',
      trim: '#4a3a38',
      floor: '#ece4d8',
      floorPattern: 'tiles',
      feature: { west: { wall: '#cfae84' } },
    },
    windows: { north: [[0.15, 9.85]] },
  },
  {
    id: 'ceo-office',
    name: 'CEO office',
    kind: 'ceo',
    ...{ x: 10, z: 0, width: 9, depth: 7 },
    enclosed: true,
    entrances: [door('south', 14.5)],
    accent: '#2f5540',
    finish: {
      wall: '#e6d9c4',
      trim: '#5f3a24',
      floor: '#e6d3b5',
      floorPattern: 'planks',
      feature: { north: { wall: '#6d4227', slats: '#7d4d2f' } },
    },
    windows: {
      north: [
        [0.15, 2.2],
        [6.95, 8.85],
      ],
    },
  },
  {
    id: 'finance',
    name: 'Finance',
    kind: 'department',
    departmentId: 'finance',
    ...{ x: 19, z: 0, width: 7, depth: 7 },
    enclosed: true,
    entrances: [door('south', 22.5)],
    accent: '#2c7a50',
    finish: {
      wall: '#7f9f86',
      trim: '#b8923f',
      floor: '#ece3d4',
      floorPattern: 'tiles',
      feature: { north: { wall: '#2b5540' } },
    },
    windows: { north: [[5.6, 6.85]] },
  },
  {
    id: 'cybersecurity',
    name: 'Cybersecurity',
    kind: 'department',
    departmentId: 'cybersecurity',
    ...{ x: 26, z: 0, width: 7, depth: 7 },
    enclosed: true,
    entrances: [door('south', 29.5)],
    accent: '#c93c4a',
    finish: {
      wall: '#30343d',
      trim: '#22252c',
      floor: '#5b606b',
      floorPattern: 'tiles',
    },
  },
  {
    id: 'ai-core',
    name: 'AI Core & server',
    kind: 'system',
    ...{ x: 33, z: 0, width: 6, depth: 7 },
    enclosed: true,
    entrances: [door('south', 36)],
    accent: '#2f7be6',
    finish: {
      wall: '#1d2745',
      trim: '#2f7be6',
      floor: '#3f485c',
      floorPattern: 'tiles',
    },
  },
  {
    id: 'languages',
    name: 'Languages & library',
    kind: 'department',
    departmentId: 'languages',
    ...{ x: 0, z: 9, width: 8, depth: 6.5 },
    enclosed: true,
    entrances: [door('north', 4)],
    accent: '#c9981f',
    finish: {
      wall: '#dfbd62',
      trim: '#9a7222',
      floor: '#e6d0ac',
      floorPattern: 'planks',
    },
    windows: { west: [[3.05, 4.2]] },
  },
  {
    id: 'operations',
    name: 'Operations',
    kind: 'department',
    departmentId: 'operations',
    ...{ x: 8, z: 9, width: 6, depth: 6.5 },
    enclosed: true,
    entrances: [door('north', 11)],
    accent: '#3a72cc',
    finish: {
      wall: '#8facd6',
      trim: '#3a72cc',
      floor: '#e9ecf0',
      floorPattern: 'tiles',
    },
  },
  {
    id: 'development',
    name: 'Development',
    kind: 'department',
    departmentId: 'development',
    ...{ x: 18, z: 9, width: 10.5, depth: 6.5 },
    enclosed: true,
    entrances: [door('north', 23.25)],
    accent: '#6a4fc0',
    finish: {
      wall: '#6b5f94',
      trim: '#352a66',
      floor: '#e5e0e6',
      floorPattern: 'tiles',
      feature: { west: { wall: '#43327c' } },
    },
    workstations: fourWorkstations(18, [1.85, 3.35], [1.6, 4.4], 1.5, 1.4),
  },
  {
    id: 'research',
    name: 'Research',
    kind: 'department',
    departmentId: 'research',
    ...{ x: 28.5, z: 9, width: 10.5, depth: 6.5 },
    enclosed: true,
    entrances: [door('north', 33.75)],
    accent: '#0f8f8c',
    finish: {
      wall: '#5f9a94',
      trim: '#0f7472',
      floor: '#ebe4d6',
      floorPattern: 'tiles',
    },
    windows: { east: [[0.15, 6.35]] },
    workstations: fourWorkstations(28.5, [7.7, 9.5], [1.1, 3.6], 1.6, 1.6),
  },
  {
    id: 'education',
    name: 'Education',
    kind: 'department',
    departmentId: 'education',
    ...{ x: 0, z: 15.5, width: 14, depth: 6.5 },
    enclosed: true,
    entrances: [door('south', 7)],
    accent: '#74902f',
    finish: {
      wall: '#9db07a',
      trim: '#5f7a2c',
      floor: '#eae4cf',
      floorPattern: 'planks',
    },
    windows: { west: [[3.6, 6.35]] },
  },
  {
    id: 'lounge-games',
    name: 'Lounge Games',
    kind: 'shared',
    ...{ x: 18, z: 15.5, width: 14, depth: 6.5 },
    enclosed: true,
    entrances: [door('south', 25)],
    accent: '#d9a22b',
    label: { x: 27.6, z: 16.6 },
    finish: {
      wall: '#2f4a3c',
      trim: '#7a4a2b',
      slats: '#9a6238',
      frame: '#2f5d4a',
      floor: '#d8d0c3',
    },
  },
  {
    id: 'innovation-lab',
    name: 'Innovation lab',
    kind: 'shared',
    ...{ x: 32, z: 15.5, width: 7, depth: 6.5 },
    enclosed: false,
    entrances: [door('south', 35.5)],
    accent: '#e07f2c',
    finish: {
      wall: '#e9c6a0',
      trim: '#c96f28',
      floor: '#e4d6be',
      floorPattern: 'planks',
    },
    windows: { east: [[0.15, 6.35]] },
  },
  {
    id: 'cafe',
    name: 'Café & coffee station',
    kind: 'shared',
    ...{ x: 0, z: 24, width: 10, depth: 7 },
    enclosed: false,
    entrances: [door('north', 5)],
    accent: '#b98346',
    finish: {
      wall: '#e3b548',
      trim: '#6b4a33',
      floor: '#ece0c8',
      floorPattern: 'tiles',
    },
    windows: { west: [[0.15, 1.5]], south: [[0.15, 9.85]] },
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
    label: { x: 14, z: 29 },
    finish: {
      wall: '#1c2740',
      trim: '#1f7a66',
      floor: '#efe9df',
      floorPattern: 'tiles',
    },
    windows: {
      south: [
        [0.15, 4.6],
        [7.4, 14.85],
      ],
    },
  },
  {
    id: 'collaboration',
    name: 'Collaboration lounge',
    kind: 'shared',
    ...{ x: 25, z: 24, width: 14, depth: 7 },
    enclosed: false,
    entrances: [door('north', 32)],
    accent: '#7d4aa3',
    finish: { wall: '#e4d6c3', trim: '#7d4aa3', floor: '#eadfce' },
    windows: { east: [[0.15, 6.85]], south: [[0.15, 13.85]] },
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
