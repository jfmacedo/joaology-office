import { ROOMS, type Rect, type Room, type Side } from './layout.ts';
import { WALL_THICKNESS } from './walls.ts';
import { factsOf, type AssetId, type Size } from './furniture.ts';

/** Quarter turns to the left, seen from above. At 0 the front faces south. */
export type Turn = 0 | 1 | 2 | 3;

export interface Placement {
  /** Stable ID, such as `cafe-bar-stool-2`. */
  id: string;
  asset: AssetId;
  roomId: string;
  /** Middle of the item, in office coordinates. */
  x: number;
  z: number;
  /** Height above the floor, for items standing on other furniture. */
  y: number;
  turn: Turn;
  accent: string;
  /**
   * The wall it hangs on or stands against, if it would hide the room when
   * seen from behind that wall. It is then left out, together with the wall.
   */
  wall?: Side;
}

/** Position in the room, measured from its north-west corner. */
type Item = readonly [
  asset: AssetId,
  x: number,
  z: number,
  turn?: Turn,
  options?: { y?: number; accent?: string; wall?: Side },
];

const FACING: Record<Turn, readonly [x: number, z: number]> = {
  0: [0, 1],
  1: [1, 0],
  2: [0, -1],
  3: [-1, 0],
};

const opposite = (turn: Turn) => ((turn + 2) % 4) as Turn;

/** A table or desk with a seat on its front side, facing it. */
function seated(
  table: AssetId,
  seat: AssetId,
  x: number,
  z: number,
  turn: Turn,
  distance: number,
): Item[] {
  const [dx, dz] = FACING[turn];
  return [
    [table, x, z, turn],
    [seat, x + dx * distance, z + dz * distance, opposite(turn)],
  ];
}

const workstation = (x: number, z: number, turn: Turn) =>
  seated('desk', 'office-chair', x, z, turn, 0.8);

/** A table with seats on the given sides, all facing it. */
const around = (
  table: AssetId,
  seat: AssetId,
  x: number,
  z: number,
  sides: readonly Turn[],
  distance = 0.8,
): Item[] => [
  [table, x, z],
  ...sides.map((side): Item => {
    const [dx, dz] = FACING[side];
    return [seat, x + dx * distance, z + dz * distance, opposite(side)];
  }),
];

const row = (
  asset: AssetId,
  xs: readonly number[],
  z: number,
  turn: Turn = 0,
): Item[] => xs.map((x) => [asset, x, z, turn]);

const MUSTARD = '#d9a93f';
const FOREST = '#24513b';
const TEAL = '#238b86';
const PURPLE = '#6b46a8';
const NAVY = '#2f4a78';
const CLAY = '#b9653f';
const CONCRETE = '#c9c3ba';

const plant = (x: number, z: number, pot: string = CLAY): Item => [
  'plant-bush',
  x,
  z,
  0,
  { accent: pot },
];

const ARRANGEMENTS: Record<string, readonly Item[]> = {
  meetings: [
    ['rug-large', 5.1, 3.1, 0, { accent: '#d9c8ae' }],
    ['conference-table', 5.1, 3.1],
    ...row('meeting-chair', [2.85, 3.75, 4.65, 5.55, 6.45, 7.35], 1.95),
    ...row('meeting-chair', [2.85, 3.75, 4.65, 5.55, 6.45, 7.35], 4.25, 2),
    ['planter-dark', 1.9, 6.6],
    ['planter-dark', 8.1, 6.6],
    ['plant-tall', 0.6, 0.6],
    ['plant-tall', 9.4, 0.6],
    ['credenza', 9.65, 3.2, 3, { accent: '#7a3b55' }],
  ],
  'ceo-office': [
    ['rug-large', 4.95, 3.2, 0, { accent: '#dccbb0' }],
    ['executive-desk', 4.6, 3.1, 2],
    ['executive-chair', 4.6, 2.05],
    ...row('visitor-chair', [4.05, 5.15], 4.25, 2),
    ['lit-bookcase', 2.72, 0.3, 0, { wall: 'north' }],
    ['lit-bookcase', 6.43, 0.3, 0, { wall: 'north' }],
    ['long-sofa', 0.65, 3.1, 1],
    ['marble-table', 2.2, 3.1],
    ['armchair', 2.2, 1.7, 0],
    ['armchair', 2.2, 4.5, 2],
    ['arc-lamp', 0.4, 1.4],
    ['plant-gold', 0.6, 0.55],
    ['plant-gold', 7.9, 0.6],
    ['plant-gold', 0.6, 5.6],
    ['credenza', 8.65, 3.5, 3],
    ['plant-gold', 8.4, 6.2],
  ],
  finance: [
    ['rug', 1.6, 3.4, 1, { accent: FOREST }],
    ['oval-table', 1.55, 3.4, 1],
    ...[2.95, 3.85].flatMap((z): Item[] => [
      ['dining-chair', 0.65, z, 1],
      ['dining-chair', 2.45, z, 3],
    ]),
    ['finance-desk', 4.9, 3.1, 2],
    ['finance-chair', 4.9, 2.05],
    ...row('visitor-chair', [4.35, 5.45], 4.25, 2),
    ['credenza', 3.1, 0.4],
    ['printer', 2.1, 0.4, 0, { y: 0.735 }],
    ['safe', 5.05, 0.5],
    ['plant-gold', 0.6, 0.65],
    ['plant-gold', 6.4, 0.6],
    ['plant-gold', 0.6, 6.2],
    ['plant-gold', 6.3, 6.2],
  ],
  cybersecurity: [
    ['security-desk', 3.55, 2.5],
    ['security-chair', 2, 3.55, 2],
    ['security-chair', 3.55, 3.45, 2],
    ['security-chair', 5.1, 3.55, 2],
    ['server-rack', 5.7, 0.65, 0, { wall: 'north' }],
    ['server-rack', 6.5, 0.65, 0, { wall: 'north' }],
    ['dark-shelf', 0.35, 2.7, 1],
    ...around('round-table', 'guest-chair', 1.35, 5.05, [0, 1, 2, 3], 0.78),
    ['low-cabinet', 6.65, 4.6, 3, { accent: '#b23a47' }],
    ['plant-tall', 0.6, 0.6],
    ['plant-tall', 6.4, 6.3],
  ],
  'ai-core': [
    ...[0.65, 1.5, 2.35, 3.2, 4.05].map((x): Item => [
      'server-rack',
      x,
      0.75,
      0,
      { wall: 'north' },
    ]),
    ['cooling-unit', 5.3, 0.65, 0, { wall: 'north' }],
    ['cable-channels', 2.35, 2.9],
    ['core-column', 2.35, 3.3],
    ['standing-console', 5.2, 3.3, 3],
    ['stool', 4.3, 3.3, 1],
  ],
  languages: [
    // The owner's sketch, turned so that the approved north door stays.
    ...(
      [
        [0.5, '#3b6fb5'],
        [1.2, '#c9473f'],
        [1.9, '#4f8f5b'],
        [2.6, '#d98a2b'],
      ] as const
    ).map(([z, accent]): Item => [
      'language-shelf',
      0.35,
      z,
      1,
      { accent, wall: 'west' },
    ]),
    ...around('library-table', 'guest-chair', 3, 3.2, [0, 1, 2, 3], 1.1),
    ['library-bench', 5.6, 6, 2],
    ...row('office-chair', [4.9, 6.3], 5.25),
    // Charlotte's own desk.
    ...workstation(7.45, 3.6, 3),
    ['rug-round', 6.5, 1.3, 0, { accent: NAVY }],
    ['armchair', 5.55, 1.3, 1],
    ['side-table', 6.5, 1.3],
    ['armchair', 7.42, 1.3, 3],
    ['floor-lamp', 6.5, 0.45],
    ['globe', 0.75, 5.7],
    ['plant-tall', 0.6, 3.65],
    ['plant-tall', 7.6, 5.4],
  ],
  operations: [
    ['rug', 3, 2.9, 0, { accent: '#8ca3c4' }],
    ['operations-desk', 3, 2.45],
    ['office-chair', 3, 3.3, 2],
    ['low-cabinet', 0.4, 1.7, 1],
    ['printer', 0.4, 1.4, 1, { y: 0.77 }],
    ...[2.95, 3.5, 4.05].map((z): Item => ['filing-cabinet', 0.4, z, 1]),
    ['low-bookshelf', 0.35, 5.35, 1],
    ...around('round-table', 'guest-chair', 4.5, 5.1, [0, 1, 3]),
    ['floor-lamp', 5.6, 3.6],
    ['plant-tall', 5.55, 1.4],
    ['plant-tall', 2.5, 6],
  ],
  development: [
    ['rug-large', 2.55, 3.7, 1, { accent: '#8573ad' }],
    ['developer-table', 2.6, 3.7, 1],
    ...[2.3, 5.1].flatMap((z): Item[] => [
      ['office-chair', 1.42, z, 1],
      ['office-chair', 3.78, z, 3],
    ]),
    ['low-bookshelf', 0.35, 2.7, 1],
    ['low-bookshelf', 0.35, 4.55, 1],
    ['coffee-cabinet', 9.45, 0.4],
    ['rug-round', 8.3, 4.4, 0, { accent: PURPLE }],
    ['side-table', 8.3, 4.4],
    ['pouf', 7.6, 3.75],
    ['pouf', 9.05, 3.85],
    ['pouf', 8.35, 5.25],
    ['plant-tall', 0.6, 0.6],
    ['plant-tall', 7.1, 0.6],
    ['plant-tall', 9.9, 5.9],
    ['floor-lamp', 9.95, 2.6],
    ['plant-tall', 0.6, 6],
  ],
  research: [
    ['rug', 2.7, 2.9, 0, { accent: '#a9c2b4' }],
    ['research-table', 2.7, 2.9],
    ...row('bar-stool', [2.15, 3.25], 2.05),
    ...row('bar-stool', [2.15, 3.25], 3.75, 2),
    ...[1.55, 4.05].flatMap((z) =>
      [7.7, 9.5].flatMap((x) =>
        seated('research-desk', 'office-chair', x, z, 0, 0.8),
      ),
    ),
    ['low-bookshelf', 0.35, 1.5, 1],
    ['low-bookshelf', 0.35, 3.4, 1],
    ['rug-round', 1.5, 5.4, 0, { accent: '#4f8f86' }],
    ['armchair', 1.5, 5.6, 1],
    ['globe', 0.45, 4.75],
    ['side-table', 1.5, 4.75],
    ['floor-lamp', 0.5, 6.1],
    ['low-cabinet', 3.4, 6.15, 2],
    ['plant-tall', 0.6, 0.35],
    ['plant-tall', 10.05, 6.1],
    ['plant-tall', 6.75, 6],
  ],
  education: [
    ['shared-workstation', 4.1, 3.4],
    ...row('office-chair', [2.7, 4.1, 5.5], 2.2),
    ...row('office-chair', [2.7, 4.1, 5.5], 4.6, 2),
    ...workstation(10, 2, 3),
    ...row('low-bookshelf', [8.3, 10.3, 12.3], 0.4),
    ['bookshelf', 13.6, 2.2, 3, { wall: 'east' }],
    ...around('round-table', 'guest-chair', 7.8, 3.5, [0, 2], 0.8),
    ['rug', 11.8, 4.7, 0, { accent: '#8a9f5b' }],
    ['coffee-table-books', 11.8, 4.9],
    ['bean-bag', 10.7, 4.9, 1, { accent: '#7f9650' }],
    ['armchair', 12.95, 4.9, 3, { accent: '#74902f' }],
    ['bean-bag', 11.8, 3.8, 0, { accent: MUSTARD }],
    ['floor-lamp', 13.5, 3.75],
    ['plant-tall', 13.45, 0.6],
    ['plant-tall', 0.6, 5.8],
    ['plant-tall', 0.6, 3.6],
    plant(9, 5.85, '#8a9f5b'),
    ['plant-tall', 6.6, 0.5],
  ],
  'lounge-games': [
    // Television corner.
    ['game-carpet', 2.3, 4.6, 0, { accent: '#7d9a86' }],
    ['media-wall', 0.35, 4.7, 1, { wall: 'west' }],
    ['coffee-table-books', 2.4, 4.7],
    ['sofa', 3.8, 4.7, 3, { accent: MUSTARD }],
    ['bean-bag', 1.8, 3.2, 0, { accent: '#cf6a43' }],
    ['bean-bag', 2.9, 3.2, 0, { accent: '#4c7d62' }],
    // Table football.
    ['game-carpet', 5.6, 1.9, 0, { accent: '#d9c39a' }],
    ['foosball', 5.8, 1.8],
    ['low-cabinet', 4.2, 0.4, 0, { accent: FOREST }],
    ['glass-partition', 8.1, 2.4, 1],
    // Table tennis.
    ['sports-floor', 11.1, 3.2],
    ['table-tennis', 11.1, 3.3],
    ['sofa', 11.1, 0.6, 0, { accent: '#cf6a43' }],
    ['side-table', 12.6, 0.6],
    ['bean-bag', 9, 5.7, 1, { accent: MUSTARD }],
    ['ball', 9.1, 4.8],
    ['floor-lamp', 9.6, 0.5],
    ['plant-tall', 13.4, 0.7],
    plant(13.4, 5.9),
    ['plant-tall', 0.6, 0.6],
    ['plant-tall', 5.1, 6],
  ],
  'innovation-lab': [
    ['tool-board', 1.55, 0.4],
    ['idea-board', 3.9, 0.4, 0, { accent: '#e58a3c' }],
    ['workbench', 3.4, 1.8],
    ...row('stool', [2.8, 4], 2.55, 2),
    ['workbench', 3.4, 3.8],
    ...row('stool', [2.8, 4], 4.55, 2),
    ['material-rack', 0.45, 2.6, 1],
    ['low-cabinet', 6, 0.45],
    ['prototype-printer', 5.7, 0.45, 0, { y: 0.77 }],
    ['low-cabinet', 6.6, 2.6, 3],
    ['floor-lamp', 6.55, 4],
    plant(0.7, 5.8, CONCRETE),
    ['plant-tall', 6.3, 5.8],
  ],
  cafe: [
    ['kitchen-run', 0.42, 3.8, 1, { wall: 'west' }],
    ['microwave', 0.42, 2.1, 1, { y: 0.94, wall: 'west' }],
    ['espresso-machine', 0.42, 5.2, 1, { y: 0.94, wall: 'west' }],
    ['fridge', 0.42, 6.43, 1, { wall: 'west' }],
    ['kitchen-island', 2.75, 3.7, 1],
    ...[2.65, 3.35, 4.05, 4.75].map((z): Item => ['bar-stool', 3.6, z, 3]),
    ['banquette', 8.15, 0.5],
    ...around('round-table', 'cafe-chair', 7.45, 1.4, [0], 0.75),
    ...around('round-table', 'cafe-chair', 8.85, 1.4, [0], 0.75),
    ...around('round-table', 'cafe-chair', 5.8, 3.1, [1, 3], 0.75),
    ...around('round-table', 'cafe-chair', 5.8, 5.4, [0, 1, 2, 3], 0.75),
    ...around('round-table', 'cafe-chair', 8.4, 4.6, [0, 1, 2, 3], 0.75),
    ['plant-tall', 6.3, 0.5],
    ['plant-tall', 0.6, 0.7],
    ['planter-box', 2.7, 6.6, 2],
    plant(9.4, 6.3, CONCRETE),
  ],
  reception: [
    ['feature-wall', 11.5, 0.5, 0, { wall: 'north' }],
    ['reception-desk', 11.5, 3.3],
    ['office-chair', 11.5, 2.2],
    ['vase', 10.1, 3.4, 0, { y: 1.08 }],
    ['rug-large', 2.45, 3.2, 1, { accent: '#d8cab2' }],
    ['long-sofa', 0.75, 3.2, 1],
    ['drum-table', 2.3, 3.2],
    ['armchair', 2.3, 1.7],
    ['armchair', 2.3, 4.7, 2],
    ['arc-lamp', 0.5, 1.4],
    ['plant-tall', 4, 6.3],
    ['plant-tall', 4.1, 0.7],
    ['planter-box', 11.5, 6.6, 2],
    ['planter-low', 14.55, 0.8, 0, { accent: '#24513b' }],
    ['planter-low', 8.45, 6.5, 0, { accent: '#24513b' }],
  ],
  collaboration: [
    // A: conversation.
    ['rug-large', 2.7, 2.6, 0, { accent: '#cfc0b4' }],
    ['long-sofa', 0.7, 2.6, 1],
    ['drum-table', 2.4, 2.6],
    ['armchair', 4.05, 1.9, 3],
    ['armchair', 4.05, 3.3, 3],
    ['arc-lamp', 0.4, 0.8],
    ['planter-box', 3, 0.4],
    // B: working together.
    ['rug-large', 11, 3.7, 0, { accent: '#d3c6bd' }],
    ['high-table', 11, 3.9],
    ...row('bar-stool', [10, 11, 12], 3.1),
    ...row('bar-stool', [10, 11, 12], 4.7, 2),
    ['mobile-display', 9.9, 0.9],
    ['mobile-whiteboard', 12.3, 0.9],
    // C: central garden.
    ['tree-bench', 7, 4],
    ['string-lights', 7, 4],
    ['planter-box', 7, 6.6, 2],
    // Quiet calls.
    ['phone-booth', 0.75, 4.75, 1],
    ['phone-booth', 0.75, 6.05, 1],
  ],
};

/** Furniture colours that differ from the room's label colour. */
const ACCENTS: Record<string, string> = {
  'ceo-office': FOREST,
  finance: FOREST,
  cybersecurity: NAVY,
  languages: MUSTARD,
  research: TEAL,
  cafe: '#dfae3f',
  collaboration: PURPLE,
};

/** Position along the wall from its north or west end, and height. */
type Mounted = readonly [asset: AssetId, wall: Side, along: number, y: number];

/** Hung where the wall stays full height when seen from inside the room. */
const DECORATION: Record<string, readonly Mounted[]> = {
  meetings: [['presentation-screen', 'west', 3.1, 0.55]],
  'ceo-office': [['dublin-panorama', 'north', 4.58, 1.15]],
  finance: [
    ['slat-panel', 'north', 0.65, 0.05],
    ['finance-dashboard', 'north', 3.1, 0.88],
  ],
  cybersecurity: [
    ['slat-panel', 'north', 0.6, 0.05],
    ['security-wall', 'north', 3.2, 0.92],
    ['light-strip', 'north', 6.05, 2.38],
  ],
  'ai-core': [
    ['art-circuit', 'east', 3.6, 0.6],
    ['light-strip', 'north', 1.4, 2.35],
    ['light-strip', 'north', 3.6, 2.35],
  ],
  languages: [
    ['world-map', 'west', 5.35, 0.75],
    ['clock-panel', 'west', 5.35, 1.82],
  ],
  operations: [
    ['operations-dashboard', 'north', 1.02, 0.95],
    ['calendar-board', 'north', 4.98, 0.95],
    ['task-board', 'east', 3.6, 0.85],
  ],
  development: [
    ['development-dashboard', 'west', 3.6, 0.95],
    ['art-code', 'west', 1.1, 1.35],
    ['sprint-board', 'north', 2.1, 0.9],
    ['architecture-board', 'north', 8.3, 1.02],
  ],
  research: [
    ['methodology-board', 'north', 2.2, 0.95],
    ['knowledge-board', 'north', 8.4, 0.98],
  ],
  education: [
    ['digital-whiteboard', 'west', 1.75, 0.75],
    ['planning-board', 'east', 4.7, 0.95],
  ],
  'lounge-games': [['wall-mural', 'west', 1.95, 0.5]],
};

const FACING_INWARDS: Record<Side, Turn> = {
  north: 0,
  west: 1,
  south: 2,
  east: 3,
};

type Unnamed = Omit<Placement, 'id'>;

function hang(room: Room, [asset, wall, along, y]: Mounted): Unnamed {
  // Wall faces, skirting and slats are up to 2.5 cm thick.
  const inset = WALL_THICKNESS / 2 + 0.025;
  const place = { asset, roomId: room.id, y, wall, accent: room.accent };
  const turn = FACING_INWARDS[wall];
  switch (wall) {
    case 'north':
      return { ...place, turn, x: room.x + along, z: room.z + inset };
    case 'south':
      return {
        ...place,
        turn,
        x: room.x + along,
        z: room.z + room.depth - inset,
      };
    case 'west':
      return { ...place, turn, x: room.x + inset, z: room.z + along };
    case 'east':
      return {
        ...place,
        turn,
        x: room.x + room.width - inset,
        z: room.z + along,
      };
  }
}

/** Counts the copies in each room, so a change elsewhere renames nothing. */
function named(items: readonly Unnamed[]): Placement[] {
  const copies = new Map<string, number>();
  return items.map((item) => {
    const kind = `${item.roomId}-${item.asset}`;
    const copy = (copies.get(kind) ?? 0) + 1;
    copies.set(kind, copy);
    return { id: `${kind}-${copy}`, ...item };
  });
}

/** The approved furniture, as the office looks before anyone changes it. */
export const PLACEMENTS: readonly Placement[] = named(
  ROOMS.flatMap((room) => [
    ...(ARRANGEMENTS[room.id] ?? []).map(
      ([asset, x, z, turn = 0, options]): Unnamed => ({
        asset,
        roomId: room.id,
        x: room.x + x,
        z: room.z + z,
        y: options?.y ?? 0,
        turn,
        ...(options?.wall && { wall: options.wall }),
        accent: options?.accent ?? ACCENTS[room.id] ?? room.accent,
      }),
    ),
    ...(DECORATION[room.id] ?? []).map((item) => hang(room, item)),
  ]),
);

type Placed = Pick<Placement, 'asset' | 'x' | 'z' | 'turn'>;

/** The area a placed item occupies, or null if it does not block the way. */
export function placedFootprint(placement: Placed): Rect | null {
  const size = factsOf(placement.asset).footprint;
  return size && placedArea(placement, size);
}

/** The floor below an item of a certain size, turned as it stands. */
export function placedArea(placement: Placed, size: Size): Rect {
  const sideways = placement.turn % 2 === 1;
  const width = sideways ? size.depth : size.width;
  const depth = sideways ? size.width : size.depth;
  return {
    x: placement.x - width / 2,
    z: placement.z - depth / 2,
    width,
    depth,
  };
}
