import {
  ACCENT,
  PALETTE as P,
  books,
  box,
  cylinder,
  deskPlant,
  foliage,
  fourLegs,
  glass,
  glow,
  halfTurn,
  halo,
  keyboard,
  monitor,
  move,
  mug,
  penCup,
  repeat,
  sphere,
  woodTop,
  type Part,
} from './parts.ts';
import {
  pick,
  seatShell,
  shelfFrame,
  sofaParts,
  standFeet,
  wheelBase,
  type Asset,
} from './common.ts';
import { EXECUTIVE } from './executive.ts';
import { STUDIO } from './studio.ts';
import {
  DUBLIN,
  LAND_CELLS,
  MAP_COLUMNS,
  MAP_ROWS,
  type MapPoint,
} from './worldMap.ts';

const blankPanel = (width: number, height: number, bottom: number): Part[] => [
  box([0, bottom, 0], [width, height, 0.08], P.ink, 0.03),
  box(
    [0, bottom + 0.05, 0.035],
    [width - 0.1, height - 0.1, 0.02],
    P.screen,
    0.01,
  ),
];

/** Places a point of the world map on a wall panel facing +Z. */
const onPanel = (
  { column, row }: MapPoint,
  width: number,
  height: number,
  bottom: number,
): readonly [x: number, y: number] => [
  ((column + 0.5) / MAP_COLUMNS - 0.5) * width,
  bottom + (1 - (row + 0.5) / MAP_ROWS) * height,
];

/** The size and height of the moss map on the reception wall. */
const MOSS_MAP = { width: 4.8, height: 1.72, bottom: 0.3 } as const;

/** Where Dublin is on the reception wall, seen from the front. */
export const DUBLIN_ON_WALL = onPanel(
  DUBLIN,
  MOSS_MAP.width,
  MOSS_MAP.height,
  MOSS_MAP.bottom,
);

/** One side of the shared workstation: three computers and their things. */
const sharedSide: Part[] = [-1.4, 0, 1.4].flatMap((x, i) => [
  ...monitor([x, 0.76, 0.16], 0.66, 0, P.leafLight),
  ...keyboard([x, 0.76, 0.52]),
  ...(i === 1 ? mug([x + 0.52, 0.76, 0.4]) : penCup([x + 0.5, 0.76, 0.22])),
  box([x - 0.48, 0.76, 0.48], [0.2, 0.03, 0.27], ACCENT, 0, [0, 0.15, 0]),
]);

const disc = (
  x: number,
  y: number,
  radius: number,
  color: string,
  depth = 0.03,
): Part =>
  cylinder([x, y - depth / 2, 0.02], radius, depth, color, 0.004, [
    Math.PI / 2,
    0,
    0,
  ]);

const bar = (
  x: number,
  y: number,
  length: number,
  color: string,
  angle = 0,
  thickness = 0.06,
): Part =>
  box([x, y - thickness / 2, 0.03], [length, thickness, 0.04], color, 0, [
    0,
    0,
    angle,
  ]);

const foosballRods: Part[] = repeat(6, (i) => {
  const x = -0.5 + i * 0.2;
  const color = i % 2 === 0 ? P.red : P.blue;
  return [
    cylinder([x, 0.4, 0], 0.012, 1.02, P.steel, 0.002, [Math.PI / 2, 0, 0]),
    cylinder(
      [x, 0.85, (i % 2 === 0 ? 1 : -1) * 0.47],
      0.025,
      0.12,
      P.ink,
      0.01,
      [Math.PI / 2, 0, 0],
    ),
    ...[-0.18, 0, 0.18].map((z) =>
      box([x, 0.83, z], [0.035, 0.13, 0.05], color, 0.012),
    ),
  ];
});

export const CATALOGUE = {
  ...EXECUTIVE,
  ...STUDIO,

  // Work
  desk: {
    name: 'Desk with two monitors',
    footprint: { width: 1.8, depth: 0.85 },
    parts: [
      ...woodTop([0, 0.7, 0], [1.8, 0.06, 0.85]),
      box([-0.8, 0, 0], [0.06, 0.7, 0.72], P.ink, 0.02),
      box([0.62, 0, 0], [0.42, 0.7, 0.72], P.white, 0.03),
      ...[0.1, 0.32, 0.54].map((y) =>
        box([0.62, y, 0.355], [0.16, 0.025, 0.03], P.graphite, 0.008),
      ),
      box([-0.1, 0.35, -0.34], [1.36, 0.3, 0.03], P.ink, 0.01),
      ...monitor([-0.36, 0.76, -0.2], 0.62, 0.14),
      ...monitor([0.32, 0.76, -0.2], 0.62, -0.14),
      box([0, 0.76, 0.18], [0.78, 0.006, 0.34], ACCENT, 0),
      box([-0.06, 0.765, 0.18], [0.44, 0.02, 0.15], P.white, 0.008),
      box([0.28, 0.765, 0.18], [0.06, 0.025, 0.1], P.white, 0.01),
      ...mug([0.72, 0.76, 0.12]),
      box([-0.72, 0.76, 0.1], [0.22, 0.05, 0.3], P.cream, 0.01, [0, 0.2, 0]),
    ],
  },
  'office-chair': {
    name: 'Office chair',
    footprint: { width: 0.6, depth: 0.6 },
    seat: true,
    parts: [
      ...wheelBase,
      ...seatShell(ACCENT),
      ...[-1, 1].flatMap((side) => [
        box([side * 0.28, 0.46, 0], [0.03, 0.2, 0.04], P.ink, 0.01),
        box([side * 0.28, 0.64, 0.02], [0.06, 0.035, 0.28], P.ink, 0.015),
      ]),
    ],
  },
  workbench: {
    name: 'Workbench',
    footprint: { width: 2.4, depth: 0.95 },
    parts: [
      ...woodTop([0, 0.84, 0], [2.4, 0.1, 0.95]),
      ...fourLegs(2.2, 0.76, 0.84, P.graphite, 0.045),
      box([0, 0.24, 0], [2.2, 0.05, 0.76], P.oakDark, 0.02),
      ...[-0.75, -0.25, 0.3].map((x, i) =>
        box(
          [x, 0.29, 0.05],
          [0.4, 0.26, 0.5],
          [P.blue, P.yellow, ACCENT][i]!,
          0.03,
        ),
      ),
      // Vice, cutting mat, wooden prototype and small tools.
      box([-1, 0.94, 0.3], [0.2, 0.16, 0.24], P.steel, 0.03),
      cylinder([-1, 0.92, 0.3], 0.015, 0.34, P.graphite, 0.003, [
        0,
        0,
        Math.PI / 2,
      ]),
      box([0.05, 0.94, 0.08], [0.8, 0.01, 0.5], P.leafDark, 0),
      box([-0.12, 0.95, 0.06], [0.2, 0.14, 0.2], P.sand, 0.02, [0, 0.4, 0]),
      cylinder([0.18, 0.95, 0.08], 0.07, 0.2, P.oak),
      box([0.75, 0.94, 0.14], [0.3, 0.03, 0.04], P.red, 0.01, [0, 0.5, 0]),
      box([0.86, 0.94, -0.12], [0.32, 0.14, 0.2], P.red, 0.03),
      box([0.86, 1.08, -0.12], [0.16, 0.04, 0.03], P.ink, 0.01),
    ],
  },
  'standing-console': {
    name: 'Standing console',
    footprint: { width: 1.4, depth: 0.7 },
    parts: [
      box([0, 0, -0.05], [1.2, 0.95, 0.42], P.white, 0.05),
      box([0, 0.12, 0.17], [1, 0.05, 0.02], ACCENT, 0.008),
      box([0, 0.95, 0], [1.4, 0.06, 0.68], P.ink, 0.03, [0.12, 0, 0]),
      ...monitor([0, 1, -0.16], 0.8),
      box([0, 1.0, 0.16], [0.5, 0.02, 0.15], P.white, 0.008, [0.12, 0, 0]),
    ],
  },

  'shared-workstation': {
    name: 'Shared workstation for six',
    footprint: { width: 4.4, depth: 1.7 },
    parts: [
      ...woodTop([0, 0.69, 0], [4.4, 0.07, 1.7]),
      ...[-2, 2].flatMap((x) => [
        ...[-0.7, 0.7].map((z) => box([x, 0, z], [0.06, 0.7, 0.06], P.ink, 0)),
        box([x, 0, 0], [0.06, 0.05, 1.46], P.ink, 0),
        box([x, 0.64, 0], [0.06, 0.05, 1.46], P.ink, 0),
      ]),
      box([0, 0.6, 0], [4, 0.06, 0.08], P.ink, 0),
      // Stone cabinets between the seats.
      ...[-0.7, 0.7].map((x) =>
        box([x, 0.04, 0], [0.42, 0.6, 1.3], P.stone, 0.02),
      ),
      ...sharedSide,
      ...halfTurn(sharedSide),
      ...[-0.7, 0.7].flatMap((x) => [
        cylinder([x, 0.76, 0], 0.08, 0.13, P.white, 0.015),
        sphere([x, 0.84, 0], [0.26, 0.24, 0.26], P.leaf),
        sphere([x + 0.05, 0.94, 0.02], [0.16, 0.15, 0.16], P.leafLight),
      ]),
    ],
  },
  'library-bench': {
    name: 'Library workbench with two computers',
    footprint: { width: 2.8, depth: 0.8 },
    parts: [
      ...woodTop([0, 0.69, 0], [2.8, 0.07, 0.8]),
      box([-1.32, 0, 0], [0.07, 0.69, 0.7], P.walnut, 0.015),
      box([1.32, 0, 0], [0.07, 0.69, 0.7], P.walnut, 0.015),
      box([0, 0, 0], [0.44, 0.69, 0.66], P.walnut, 0.02),
      ...[0.1, 0.4].map((y) =>
        box([0, y, 0.335], [0.36, 0.25, 0.02], ACCENT, 0),
      ),
      ...[-0.7, 0.7].flatMap((x) => [
        ...monitor([x, 0.76, -0.16], 0.66),
        ...keyboard([x, 0.76, 0.17]),
      ]),
      ...penCup([0.02, 0.76, -0.1]),
      box([-0.08, 0.76, 0.16], [0.2, 0.05, 0.27], P.terracotta, 0),
      box([-0.07, 0.81, 0.16], [0.18, 0.04, 0.25], P.teal, 0, [0, 0.2, 0]),
    ],
  },

  // Seating
  'guest-chair': {
    name: 'Guest chair',
    footprint: { width: 0.62, depth: 0.62 },
    seat: true,
    parts: [
      ...fourLegs(0.44, 0.42, 0.42, P.oak, 0.022),
      ...seatShell(P.cream),
      box([0, 0.5, 0.03], [0.44, 0.05, 0.42], ACCENT, 0.02),
    ],
  },
  'cafe-chair': {
    name: 'Café chair',
    footprint: { width: 0.5, depth: 0.5 },
    seat: true,
    parts: [
      ...fourLegs(0.36, 0.36, 0.44, P.oak, 0.02),
      box([0, 0.43, 0], [0.44, 0.06, 0.44], ACCENT, 0.025),
      ...[-1, 1].map((side) =>
        box([side * 0.18, 0.47, -0.2], [0.035, 0.4, 0.035], P.oak, 0.012),
      ),
      box([0, 0.7, -0.2], [0.44, 0.2, 0.05], ACCENT, 0.024),
    ],
  },
  stool: {
    name: 'Stool',
    footprint: { width: 0.42, depth: 0.42 },
    seat: true,
    parts: [
      ...fourLegs(0.26, 0.26, 0.6, P.graphite, 0.018),
      cylinder([0, 0.22, 0], 0.17, 0.02, P.graphite, 0.005),
      cylinder([0, 0.58, 0], 0.2, 0.08, ACCENT, 0.03),
    ],
  },
  banquette: {
    name: 'Upholstered bench',
    footprint: { width: 3, depth: 0.75 },
    seat: true,
    parts: [
      box([0, 0, -0.32], [3, 1.15, 0.1], P.walnut, 0.02),
      box([0, 0, 0.02], [3, 0.3, 0.62], P.walnut, 0.02),
      ...[-0.99, 0, 0.99].flatMap((x) => [
        box([x, 0.29, 0.05], [0.96, 0.16, 0.62], P.graphite, 0.05),
        box([x, 0.46, -0.22], [0.96, 0.56, 0.14], ACCENT, 0.05, [-0.08, 0, 0]),
      ]),
      box(
        [-1.2, 0.45, -0.04],
        [0.36, 0.32, 0.12],
        P.cream,
        0.05,
        [-0.3, 0.3, 0],
      ),
      box(
        [0.9, 0.45, -0.04],
        [0.36, 0.32, 0.12],
        P.leaf,
        0.05,
        [-0.3, -0.2, 0],
      ),
    ],
  },
  sofa: {
    name: 'Three-seat sofa',
    footprint: { width: 2.1, depth: 0.9 },
    seat: true,
    parts: sofaParts(2.1, 3),
  },
  'bean-bag': {
    name: 'Bean bag',
    footprint: { width: 0.85, depth: 0.85 },
    seat: true,
    parts: [
      sphere([0, -0.04, 0], [0.86, 0.5, 0.84], ACCENT),
      sphere([0, 0.1, -0.13], [0.76, 0.56, 0.54], ACCENT, [-0.2, 0, 0]),
    ],
  },

  // Tables
  'round-table': {
    name: 'Round table',
    footprint: { width: 0.9, depth: 0.9 },
    parts: [
      cylinder([0, 0, 0], 0.26, 0.03, P.ink),
      cylinder([0, 0.02, 0], 0.04, 0.68, P.ink, 0.005),
      cylinder([0, 0.69, 0], 0.45, 0.05, P.oak, 0.02),
      cylinder([0, 0.741, 0], 0.36, 0.003, P.oakDark, 0),
      cylinder([0, 0.742, 0], 0.35, 0.004, P.oak, 0),
      ...mug([0.16, 0.745, 0.1]),
      box(
        [-0.12, 0.745, -0.02],
        [0.2, 0.015, 0.26],
        ACCENT,
        0.004,
        [0, 0.4, 0],
      ),
    ],
  },
  'library-table': {
    name: 'Large round table',
    footprint: { width: 1.5, depth: 1.5 },
    parts: [
      cylinder([0, 0, 0], 0.42, 0.04, P.walnutDark),
      cylinder([0, 0.03, 0], 0.09, 0.67, P.walnut, 0.01),
      cylinder([0, 0.69, 0], 0.75, 0.06, P.oak, 0.025),
      cylinder([0, 0.751, 0], 0.62, 0.003, P.oakDark, 0),
      cylinder([0, 0.752, 0], 0.605, 0.004, P.oak, 0),
      ...[
        [0.3, 0.2, P.teal, 0.4],
        [-0.34, 0.12, P.terracotta, -0.3],
        [0.02, -0.38, P.navy, 0.1],
      ].flatMap(([x, z, color, turn]) => [
        box(
          [x as number, 0.756, z as number],
          [0.36, 0.02, 0.25],
          color as string,
          0,
          [0, turn as number, 0],
        ),
        box(
          [x as number, 0.776, z as number],
          [0.33, 0.012, 0.22],
          P.white,
          0,
          [0, turn as number, 0],
        ),
      ]),
      cylinder([0, 0.756, 0], 0.06, 0.12, P.white, 0.02),
      sphere([0, 0.85, 0], [0.18, 0.16, 0.18], P.leafLight),
    ],
  },

  // Storage and boards
  bookshelf: {
    name: 'Bookshelf',
    footprint: { width: 1.8, depth: 0.4 },
    parts: [
      ...shelfFrame(1.8, 1.95, 5),
      ...repeat(5, (i) => books([-0.84, 0.09 + i * 0.37, 0.02], 1.68, i + 1)),
    ],
  },
  'language-shelf': {
    name: 'Bookshelf for one language',
    footprint: { width: 0.7, depth: 0.4 },
    parts: [
      ...shelfFrame(0.7, 1.8, 4),
      ...repeat(4, (level) => {
        const y = 0.09 + level * 0.425;
        const count = 8 - (level % 2);
        return repeat(count, (i) => [
          box(
            [-0.27 + i * 0.075, y, 0.02],
            [0.06, 0.25 + ((i * 7 + level) % 4) * 0.025, 0.22],
            pick([ACCENT, ACCENT, P.cream, ACCENT, P.sand], i + level),
            0,
          ),
        ]);
      }),
      // The sign with the language is drawn on this board.
      box([0, 1.8, 0.12], [0.68, 0.24, 0.04], ACCENT, 0),
    ],
  },
  'low-cabinet': {
    name: 'Low cabinet',
    footprint: { width: 1.6, depth: 0.45 },
    parts: [
      box([0, 0.06, 0], [1.6, 0.68, 0.42], P.white, 0.03),
      box([0, 0, 0], [1.5, 0.08, 0.36], P.ink, 0.01),
      box([0, 0.73, 0], [1.6, 0.04, 0.45], P.oak, 0.015),
      ...[-0.52, 0, 0.52].flatMap((x, i) => [
        box(
          [x, 0.12, 0.2],
          [0.48, 0.56, 0.03],
          i === 1 ? ACCENT : P.cream,
          0.012,
        ),
        box([x + 0.17, 0.4, 0.215], [0.025, 0.14, 0.03], P.graphite, 0.008),
      ]),
    ],
  },
  'filing-cabinet': {
    name: 'Filing cabinet',
    footprint: { width: 0.55, depth: 0.6 },
    parts: [
      box([0, 0, 0], [0.55, 1.2, 0.58], ACCENT, 0.03),
      ...repeat(3, (i) => [
        box(
          [0, 0.06 + i * 0.38, 0.285],
          [0.47, 0.34, 0.04],
          i % 2 === 0 ? P.cream : P.white,
          0.015,
        ),
        box([0, 0.25 + i * 0.38, 0.31], [0.18, 0.03, 0.03], P.graphite, 0.008),
      ]),
    ],
  },
  safe: {
    name: 'Safe',
    footprint: { width: 0.7, depth: 0.7 },
    parts: [
      box([0, 0, 0], [0.7, 0.9, 0.62], P.graphite, 0.05),
      box([0, 0.08, 0.29], [0.56, 0.74, 0.06], P.steel, 0.03),
      cylinder([0, 0.4, 0.31], 0.11, 0.04, P.ink, 0.01, [Math.PI / 2, 0, 0]),
      box([0.17, 0.32, 0.32], [0.04, 0.2, 0.04], P.yellow, 0.012),
    ],
  },
  printer: {
    name: 'Office printer',
    footprint: { width: 0.6, depth: 0.45 },
    parts: [
      box([0, 0, 0], [0.58, 0.26, 0.42], P.white, 0.04),
      box([0, 0.26, -0.03], [0.5, 0.06, 0.32], P.graphite, 0.02),
      box([0, 0.08, 0.17], [0.36, 0.05, 0.1], P.ink, 0.01),
      box([0, 0.13, 0.16], [0.26, 0.012, 0.12], P.cream, 0),
    ],
  },
  'material-rack': {
    name: 'Material rack',
    footprint: { width: 2, depth: 0.55 },
    parts: [
      ...fourLegs(1.9, 0.42, 1.3, P.graphite, 0.025),
      ...[0.12, 0.62, 1.12].map((y) =>
        box([0, y, 0], [2, 0.04, 0.5], P.oak, 0.015),
      ),
      ...[P.red, P.blue, P.yellow, P.teal].map((color, i) =>
        box([-0.72 + i * 0.48, 0.16, 0], [0.4, 0.26, 0.42], color, 0.04),
      ),
      ...repeat(6, (i) => [
        cylinder(
          [-0.8 + i * 0.32, 0.66, 0],
          0.12,
          0.34,
          [ACCENT, P.ink, P.pink, P.navy, P.cream, P.red][i]!,
          0.03,
        ),
      ]),
      box([-0.5, 1.16, 0], [0.7, 0.2, 0.36], P.sand, 0.03),
      box([0.45, 1.16, 0], [0.5, 0.14, 0.36], P.white, 0.03),
    ],
  },
  'tool-board': {
    name: 'Tool board',
    footprint: { width: 2.4, depth: 0.4 },
    parts: [
      ...standFeet(2.2, 1.7),
      box([0, 0.6, 0], [2.4, 1.15, 0.06], P.oak, 0.02),
      box([-0.85, 0.95, 0.05], [0.07, 0.5, 0.04], P.red, 0.015),
      box([-0.85, 1.42, 0.05], [0.26, 0.09, 0.06], P.steel, 0.015),
      box([-0.45, 0.95, 0.05], [0.06, 0.32, 0.05], P.yellow, 0.02),
      box([-0.45, 1.26, 0.05], [0.025, 0.24, 0.025], P.steel, 0.005),
      box([-0.05, 0.9, 0.05], [0.12, 0.62, 0.02], P.steel, 0.01, [0, 0, 0.12]),
      box([-0.02, 0.86, 0.05], [0.18, 0.18, 0.05], ACCENT, 0.03),
      cylinder([0.45, 1.15, 0.05], 0.17, 0.04, P.steel, 0.01, [
        Math.PI / 2,
        0,
        0,
      ]),
      ...[0.8, 0.94, 1.08].map((x, i) =>
        box(
          [x, 1 + i * 0.05, 0.05],
          [0.05, 0.46 - i * 0.08, 0.03],
          [P.blue, P.teal, P.ink][i]!,
          0.012,
        ),
      ),
    ],
  },

  // Reception and café
  'feature-wall': {
    name: 'Reception wall with moss world map',
    footprint: { width: 5.2, depth: 0.5 },
    parts: [
      box([0, 0, -0.02], [5.2, 2.75, 0.24], P.navy, 0.03),
      box([0, 0, 0.02], [5.2, 0.14, 0.4], P.walnut, 0.02),
      glow(box([0, 0.14, 0.17], [4.9, 0.02, 0.03], P.light, 0)),
      halo([0, 0.05, 0.25], [4.7, 0.02], 0.5, P.warmGlow),
      glow(box([0, 2.71, 0.11], [4.9, 0.025, 0.03], P.light, 0)),
      ...LAND_CELLS.map((cell, i) => {
        const [x, y] = onPanel(
          cell,
          MOSS_MAP.width,
          MOSS_MAP.height,
          MOSS_MAP.bottom,
        );
        const size = 0.115 + ((i * 7) % 5) * 0.007;
        return sphere(
          [
            x + (((i * 3) % 5) - 2) * 0.005,
            y - size / 2 + (((i * 11) % 5) - 2) * 0.005,
            0.125,
          ],
          [size, size, 0.055],
          pick([P.moss, P.mossDark, P.mossLight, P.moss], i),
          [0, 0, i],
        );
      }),
      // The Dublin marker.
      glow(
        sphere(
          [DUBLIN_ON_WALL[0], DUBLIN_ON_WALL[1] - 0.06, 0.17],
          [0.12, 0.12, 0.12],
          '#f0473c',
        ),
      ),
    ],
  },
  'reception-desk': {
    name: 'Reception desk with wooden slats',
    footprint: { width: 3.4, depth: 1 },
    overhang: 0.35,
    parts: [
      box([0, 0.06, 0.12], [3.3, 0.96, 0.58], P.walnutDark, 0.03),
      box([0, 0, 0.1], [3.1, 0.08, 0.5], P.ink, 0),
      ...repeat(27, (i) => [
        box([-1.56 + i * 0.12, 0.1, 0.42], [0.075, 0.88, 0.045], P.oak, 0),
      ]),
      ...[-1, 1].flatMap((side) =>
        [-0.1, 0.02, 0.14, 0.26, 0.38].map((z) =>
          box([side * 1.66, 0.1, z], [0.04, 0.88, 0.075], P.oak, 0),
        ),
      ),
      glow(box([0, 0.05, 0.4], [3.1, 0.025, 0.03], P.light, 0)),
      halo([0, 0.05, 0.45], [3, 0.02], 0.5, P.warmGlow),
      ...foliage(14, [1.5, 1.08, 0.1], 0.4, 0.13, 1.1),
      box([0, 1.02, 0.14], [3.4, 0.06, 0.68], P.stone, 0.025),
      ...woodTop([0, 0.7, -0.28], [3, 0.05, 0.44]),
      ...move(monitor([0, 0, 0], 0.6), [0.4, 1.08, 0.12]),
      box([-1.1, 1.08, 0.2], [0.24, 0.05, 0.32], ACCENT, 0),
      ...mug([-0.6, 1.08, 0.14]),
    ],
  },
  'kitchen-run': {
    name: 'Kitchen worktop with sink and cabinets',
    footprint: { width: 4.4, depth: 0.7 },
    parts: [
      box([0, 0, -0.32], [4.4, 2.15, 0.06], ACCENT, 0),
      box([0, 0, -0.02], [4.3, 0.1, 0.52], P.ink, 0),
      box([0, 0.08, 0], [4.4, 0.8, 0.6], P.walnut, 0.015),
      ...repeat(7, (i) => [
        box(
          [-1.88 + i * 0.627, 0.12, 0.3],
          [0.6, 0.72, 0.03],
          i % 2 === 0 ? P.walnut : '#9a6843',
          0,
        ),
        box([-1.88 + i * 0.627, 0.76, 0.325], [0.24, 0.025, 0.03], P.steel, 0),
      ]),
      box([0, 0.88, 0], [4.4, 0.06, 0.68], P.stone, 0.02),
      // Sink and tap.
      box([0, 0.935, 0.04], [0.72, 0.008, 0.42], P.steel, 0),
      box([0, 0.94, 0.04], [0.6, 0.006, 0.32], P.graphite, 0),
      cylinder([0, 0.94, -0.2], 0.02, 0.3, P.steel, 0.004),
      box([0, 1.22, -0.11], [0.035, 0.03, 0.2], P.steel, 0),
      // Wall cabinets with a light strip below.
      ...repeat(4, (i) => [
        box(
          [-1.62 + i * 1.08, 1.6, -0.14],
          [1.05, 0.5, 0.32],
          i % 2 === 0 ? P.walnut : '#9a6843',
          0.015,
        ),
        cylinder([-1.2 + i * 1.08, 1.68, 0.03], 0.02, 0.02, P.ink, 0, [
          Math.PI / 2,
          0,
          0,
        ]),
      ]),
      glow(box([0, 1.575, -0.1], [4.2, 0.02, 0.06], P.light, 0)),
      halo([0, 1.3, -0.285], [3.9, 0.14], 0.24, P.warmGlow, true),
      // Bottles, cups and a plant.
      ...repeat(5, (i) =>
        mug([-0.75 - i * 0.12, 0.94, -0.18], i % 2 ? P.yellow : P.white),
      ),
      ...['#5c8f5a', '#a5653b', '#4d7c8a'].map((color, i) =>
        cylinder([1.42 + i * 0.1, 0.94, -0.18], 0.035, 0.28, color, 0),
      ),
      ...deskPlant([-1.5, 0.94, -0.12], P.white, 1.1),
      box([0.75, 0.94, -0.12], [0.34, 0.34, 0.03], P.oak, 0, [-0.15, 0, 0]),
      ...[P.red, P.leaf, P.cream].map((color, i) =>
        cylinder([1 + i * 0.13, 0.94, -0.16], 0.045, 0.2, color),
      ),
    ],
  },
  fridge: {
    name: 'Refrigerator',
    footprint: { width: 0.75, depth: 0.7 },
    parts: [
      box([0, 0.03, 0], [0.75, 2, 0.64], P.steel, 0.04),
      box([0, 0.08, 0.31], [0.7, 0.62, 0.04], '#bcc3ca', 0.015),
      box([0, 0.74, 0.31], [0.7, 1.24, 0.04], '#bcc3ca', 0.015),
      box([-0.28, 0.42, 0.34], [0.03, 0.24, 0.03], P.graphite, 0),
      box([-0.28, 0.82, 0.34], [0.03, 0.5, 0.03], P.graphite, 0),
      box([0.1, 1.45, 0.335], [0.13, 0.16, 0.01], P.yellow, 0, [0, 0, 0.1]),
      box([0.22, 1.2, 0.335], [0.11, 0.11, 0.01], P.pink, 0, [0, 0, -0.1]),
    ],
  },
  microwave: {
    name: 'Microwave',
    footprint: { width: 0.55, depth: 0.42 },
    parts: [
      box([0, 0, 0], [0.55, 0.32, 0.38], P.graphite, 0.02),
      box([-0.07, 0.05, 0.185], [0.34, 0.22, 0.02], P.screen, 0),
      box([0.2, 0.05, 0.185], [0.09, 0.22, 0.02], P.steel, 0),
      box([0.12, 0.05, 0.2], [0.02, 0.22, 0.03], P.steel, 0),
    ],
  },
  'kitchen-island': {
    name: 'Kitchen island with hanging lamps',
    footprint: { width: 2.8, depth: 1 },
    parts: [
      ...woodTop([0, 0.95, 0], [2.8, 0.09, 1]),
      box([-1.34, 0, 0], [0.11, 0.96, 0.98], P.oak, 0.02),
      box([1.34, 0, 0], [0.11, 0.96, 0.98], P.oak, 0.02),
      box([0, 0, -0.16], [2.58, 0.95, 0.6], P.walnut, 0.015),
      ...repeat(17, (i) => [
        box([-1.2 + i * 0.15, 0.06, 0.15], [0.09, 0.84, 0.03], P.oak, 0),
      ]),
      ...[-0.8, 0, 0.8].map((x) =>
        box([x, 0.5, -0.47], [0.7, 0.36, 0.025], ACCENT, 0),
      ),
      // Fruit bowl, board and cups.
      cylinder([0.1, 1.04, -0.1], 0.2, 0.08, P.white, 0.03),
      ...[P.red, P.leafLight, P.yellow, P.terracotta].map((color, i) =>
        sphere(
          [
            0.1 + Math.sin(i * 1.6) * 0.08,
            1.08,
            -0.1 + Math.cos(i * 1.6) * 0.08,
          ],
          [0.12, 0.12, 0.12],
          color,
        ),
      ),
      box([-0.7, 1.04, 0.05], [0.5, 0.025, 0.3], P.walnut, 0.01, [0, 0.1, 0]),
      sphere([-0.72, 1.06, 0.05], [0.32, 0.12, 0.14], P.oakDark),
      ...mug([0.75, 1.04, 0.2], P.yellow),
      ...mug([0.9, 1.04, 0.1]),
      // A slim frame carries the lamps, because the office has no ceiling.
      ...[-1.34, 1.34].map((x) =>
        box([x, 1.04, 0], [0.035, 1.16, 0.035], P.ink, 0),
      ),
      box([0, 2.18, 0], [2.72, 0.035, 0.035], P.ink, 0),
      ...[-0.8, 0, 0.8].flatMap((x) => [
        cylinder([x, 1.94, 0], 0.006, 0.25, P.ink, 0),
        cylinder([x, 1.78, 0], 0.13, 0.17, P.mustard, 0.06),
        glow(cylinder([x, 1.755, 0], 0.1, 0.03, P.light, 0.01)),
      ]),
    ],
  },
  'espresso-machine': {
    name: 'Espresso machine',
    footprint: { width: 0.9, depth: 0.6 },
    parts: [
      ...fourLegs(0.74, 0.4, 0.06, P.ink, 0.025),
      box([0, 0.05, 0], [0.86, 0.1, 0.54], P.steel, 0.03),
      box([0, 0.14, -0.12], [0.84, 0.34, 0.28], P.red, 0.05),
      box([0, 0.38, 0.02], [0.88, 0.16, 0.54], P.steel, 0.05),
      box([0, 0.43, 0.285], [0.6, 0.05, 0.02], P.ink, 0.008),
      ...[-0.2, 0.2].flatMap((x) => [
        cylinder([x, 0.3, 0.16], 0.05, 0.09, P.ink, 0.01),
        box([x, 0.3, 0.24], [0.035, 0.03, 0.16], P.walnut, 0.012),
        ...mug([x, 0.15, 0.16]),
      ]),
      cylinder([0.38, 0.2, 0.2], 0.012, 0.2, P.steel, 0.003),
      ...repeat(5, (i) => mug([-0.3 + i * 0.15, 0.54, -0.02])),
    ],
  },

  // Games
  'table-tennis': {
    name: 'Table tennis table',
    footprint: { width: 2.74, depth: 1.53 },
    parts: [
      box([0, 0.71, 0], [2.74, 0.05, 1.525], P.blue, 0.015),
      ...[-0.75, 0.75].map((z) =>
        box([0, 0.76, z], [2.74, 0.003, 0.025], P.white, 0),
      ),
      ...[-1.355, 1.355].map((x) =>
        box([x, 0.76, 0], [0.025, 0.003, 1.525], P.white, 0),
      ),
      box([0, 0.76, 0], [2.74, 0.003, 0.012], P.white, 0),
      box([0, 0.76, 0], [0.02, 0.15, 1.525], P.white, 0.005),
      ...fourLegs(2, 1.1, 0.71, P.ink, 0.035),
      box([0, 0.3, 0], [1.96, 0.04, 0.05], P.ink, 0.01),
      ...[
        [-1, 0.35, P.red],
        [1, -0.35, P.ink],
      ].flatMap(([x, z, color]) => [
        cylinder([x as number, 0.763, z as number], 0.09, 0.015, `${color}`),
        box(
          [(x as number) * 1.13, 0.763, z as number],
          [0.11, 0.02, 0.03],
          P.oak,
          0.008,
        ),
      ]),
      sphere([-0.6, 0.763, 0.15], [0.05, 0.05, 0.05], P.white),
    ],
  },
  foosball: {
    name: 'Table football',
    footprint: { width: 1.5, depth: 1.1 },
    parts: [
      ...fourLegs(1.24, 0.56, 0.62, P.walnutDark, 0.05),
      box([0, 0.58, 0], [1.5, 0.2, 0.8], P.walnut, 0.03),
      box([0, 0.78, 0], [1.3, 0.01, 0.62], P.leaf, 0),
      box([0, 0.79, 0], [0.012, 0.002, 0.62], P.white, 0),
      ...[-1, 1].flatMap((side) => [
        box([0, 0.76, side * 0.36], [1.5, 0.2, 0.08], P.walnut, 0.025),
        box([side * 0.7, 0.76, 0], [0.1, 0.2, 0.8], P.walnut, 0.025),
      ]),
      ...foosballRods,
    ],
  },
  ball: {
    name: 'Basketball',
    footprint: { width: 0.3, depth: 0.3 },
    parts: [
      sphere([0, 0, 0], [0.3, 0.3, 0.3], P.terracotta),
      cylinder([0, 0.146, 0], 0.152, 0.008, P.ink, 0),
    ],
  },

  'media-wall': {
    name: 'Television (off) with game console',
    footprint: { width: 2.4, depth: 0.5 },
    parts: [
      box([0, 0, -0.2], [2.4, 2, 0.06], P.walnut, 0.01),
      ...repeat(15, (i) => [
        box([-1.12 + i * 0.16, 0.05, -0.16], [0.1, 1.92, 0.03], P.oak, 0),
      ]),
      ...move(blankPanel(1.7, 0.98, 0.72), [0, 0, -0.1]),
      box([0, 0.1, 0], [2.1, 0.36, 0.44], P.white, 0.025),
      box([0, 0, 0], [1.9, 0.1, 0.36], P.ink, 0),
      ...[-0.7, 0, 0.7].map((x, i) =>
        box([x, 0.13, 0.215], [0.66, 0.3, 0.02], i === 1 ? P.teal : P.cream, 0),
      ),
      // An invented console with two controllers.
      box([0.55, 0.46, 0.02], [0.34, 0.07, 0.24], P.ink, 0.015),
      glow(box([0.55, 0.49, 0.142], [0.2, 0.01, 0.006], P.teal, 0)),
      ...[-0.3, -0.62].map((x, i) =>
        box(
          [x, 0.46, 0.1],
          [0.19, 0.04, 0.1],
          i === 0 ? P.red : P.blue,
          0.018,
          [0, 0.3 - i * 0.5, 0],
        ),
      ),
    ],
  },
  'glass-partition': {
    name: 'Glass partition with yellow frame',
    footprint: { width: 3.6, depth: 0.12 },
    parts: [
      ...[-1.78, -0.6, 0.6, 1.78].map((x) =>
        box([x, 0, 0], [0.045, 1.9, 0.05], P.mustard, 0),
      ),
      ...[0, 1.855].map((y) =>
        box([0, y, 0], [3.6, 0.045, 0.05], P.mustard, 0),
      ),
      glass(box([0, 0.045, 0], [3.52, 1.81, 0.015], '#cfe0d6', 0)),
    ],
  },
  'game-carpet': {
    name: 'Soft carpet area',
    footprint: null,
    parts: [
      box([0, 0.02, 0], [4.2, 0.018, 3.2], ACCENT, 0),
      box([0, 0.02, 0], [3.9, 0.021, 2.9], P.sand, 0),
      box([0, 0.02, 0], [3.8, 0.024, 2.8], ACCENT, 0),
    ],
  },
  'sports-floor': {
    name: 'Wooden sports floor',
    footprint: null,
    parts: [
      box([0, 0.02, 0], [5.2, 0.014, 4.4], P.oakDark, 0),
      ...repeat(11, (i) => [
        box(
          [0, 0.02, -2 + i * 0.4],
          [5.14, 0.018, 0.38],
          i % 2 === 0 ? '#d99a55' : '#d3934e',
          0,
        ),
      ]),
      ...[-2, 2].map((z) => box([0, 0.02, z], [4.8, 0.021, 0.05], P.white, 0)),
      ...[-2.4, 2.4].map((x) =>
        box([x, 0.02, 0], [0.05, 0.021, 4.05], P.white, 0),
      ),
    ],
  },

  // Wall decoration. The back is at Z = 0 and nothing blocks the way.
  'wall-mural': {
    name: 'Geometric mural',
    footprint: null,
    parts: [
      ...[
        [-1.2, 0.95, 0.9, P.blue, 0.7],
        [-0.75, 1.0, 0.9, P.yellow, -0.8],
        [-0.95, 0.55, 0.6, P.leafLight, 0.1],
        [-0.15, 1.15, 0.8, P.red, 0.9],
        [0.2, 0.85, 0.9, P.pink, -0.5],
        [-0.05, 0.4, 0.8, P.teal, 0.35],
        [0.75, 1.1, 0.8, P.terracotta, 0.6],
        [1.15, 0.8, 0.9, P.blue, -0.9],
        [0.85, 0.4, 0.7, P.yellow, 0.15],
      ].map(([x, y, length, color, angle]) =>
        bar(
          x as number,
          y as number,
          length as number,
          color as string,
          angle as number,
          0.15,
        ),
      ),
      ...repeat(4, (i) => [
        bar(-1.25 + i * 0.05, 0.3 + i * 0.07, 0.5, P.mustard, 0.8, 0.02),
        bar(1.15 + i * 0.04, 1.3 - i * 0.07, 0.4, P.cream, -0.6, 0.02),
      ]),
    ],
  },
  'world-map': {
    name: 'World map',
    footprint: null,
    parts: [
      box([0, 0, 0.02], [2, 0.95, 0.04], P.walnut, 0),
      box([0, 0.04, 0.035], [1.92, 0.87, 0.02], '#cfe0e6', 0),
      ...LAND_CELLS.map((cell) => {
        const [x, y] = onPanel(cell, 1.84, 0.8, 0.07);
        const color =
          cell.column < 25
            ? P.terracotta
            : cell.column < 39 && cell.row < 7
              ? P.mustard
              : cell.column < 39
                ? P.leaf
                : cell.row < 13
                  ? P.teal
                  : P.red;
        return box([x, y - 0.018, 0.045], [0.031, 0.036, 0.018], color, 0);
      }),
    ],
  },
  'clock-panel': {
    name: 'Five world clocks',
    footprint: null,
    parts: [
      box([0, 0, 0.02], [2, 0.52, 0.04], P.walnut, 0),
      ...[-0.8, -0.4, 0, 0.4, 0.8].map((x) =>
        disc(x, 0.31, 0.175, P.ink, 0.05),
      ),
    ],
  },
  'art-circuit': {
    name: 'AI Core emblem: circuit lines (decorative)',
    footprint: null,
    parts: [
      ...repeat(5, (i) => {
        const y = 0.15 + i * 0.25;
        const length = 1.1 + ((i * 3) % 4) * 0.35;
        return [
          glow(bar(-1.3 + length / 2, y, length, '#7fa2ff', 0, 0.025)),
          glow(disc(-1.3 + length, y, 0.05, '#7fa2ff')),
          glow(bar(1.3 - 0.3, y + 0.1, 0.6, '#58c7c0', 0, 0.025)),
          glow(disc(0.7, y + 0.1, 0.05, '#58c7c0')),
        ];
      }),
    ],
  },
  'art-code': {
    name: 'Development emblem: code brackets',
    footprint: null,
    parts: [
      ...[-1, 1].flatMap((side) =>
        [-1, 1].map((half) =>
          glow(
            bar(
              side * 0.42,
              0.4 + half * 0.12,
              0.36,
              '#d9ccff',
              side * half * -0.75,
              0.06,
            ),
          ),
        ),
      ),
      glow(bar(0, 0.4, 0.62, '#ffc861', 1.2, 0.06)),
    ],
  },

  // AI Core
  'cooling-unit': {
    name: 'Cooling unit',
    footprint: { width: 1, depth: 0.9 },
    parts: [
      box([0, 0, 0], [1, 1.9, 0.85], P.white, 0.05),
      ...repeat(9, (i) => [
        box([0, 0.2 + i * 0.09, 0.415], [0.78, 0.04, 0.03], P.steel, 0.01),
      ]),
      cylinder([0, 1.12, 0.42], 0.29, 0.04, P.graphite, 0.01, [
        Math.PI / 2,
        0,
        0,
      ]),
      box([0, 1.8, 0.42], [0.78, 0.03, 0.02], ACCENT, 0.008),
    ],
  },

  // Greenery and finishing touches
  vase: {
    name: 'Vase of flowers',
    footprint: { width: 0.3, depth: 0.3 },
    parts: [
      cylinder([0, 0, 0], 0.08, 0.2, P.white, 0.03),
      ...repeat(6, (i) => [
        sphere(
          [
            Math.sin(i * 1.1) * 0.09,
            0.22 + (i % 3) * 0.05,
            Math.cos(i * 1.1) * 0.09,
          ],
          [0.12, 0.11, 0.12],
          i % 3 === 0 ? P.leaf : P.pink,
        ),
      ]),
    ],
  },
  globe: {
    name: 'Globe',
    footprint: { width: 0.55, depth: 0.55 },
    parts: [
      cylinder([0, 0, 0], 0.22, 0.05, P.walnut, 0.02),
      cylinder([0, 0.04, 0], 0.03, 0.55, P.walnut, 0.005),
      cylinder([0, 0.8, 0], 0.27, 0.02, P.yellow, 0.005, [
        Math.PI / 2 - 0.4,
        0.6,
        0,
      ]),
      sphere([0, 0.57, 0], [0.48, 0.48, 0.48], P.blue),
      ...[
        [0.13, 0.85, 0.12],
        [-0.08, 0.72, 0.17],
        [0.17, 0.66, 0.06],
        [0.02, 0.95, 0.02],
      ].map(([x, y, z]) =>
        sphere([x!, y!, z!], [0.17, 0.12, 0.13], P.leafLight),
      ),
    ],
  },
  'floor-lamp': {
    name: 'Floor lamp',
    footprint: { width: 0.45, depth: 0.45 },
    parts: [
      cylinder([0, 0, 0], 0.17, 0.03, P.ink),
      cylinder([0, 0.02, 0], 0.016, 1.45, P.ink, 0.003),
      glow(cylinder([0, 1.38, 0], 0.22, 0.28, P.light, 0.05)),
      halo([0, 0.05, 0], [0.3, 0.3], 0.7, P.warmGlow),
    ],
  },
  rug: {
    name: 'Rug',
    footprint: null,
    parts: [
      box([0, 0.02, 0], [3.4, 0.02, 2.6], ACCENT, 0.008),
      box([0, 0.022, 0], [3.1, 0.022, 2.3], P.cream, 0.008),
    ],
  },
} as const satisfies Record<string, Asset>;

export type AssetId = keyof typeof CATALOGUE;

/** A plain crate shown in place of an asset that no longer exists. */
export const MISSING_ASSET: Asset = {
  name: 'Missing item',
  footprint: { width: 0.8, depth: 0.8 },
  parts: [
    box([0, 0, 0], [0.8, 0.8, 0.8], P.sand, 0.04),
    box([0, 0.36, 0], [0.82, 0.08, 0.82], P.terracotta, 0.02),
  ],
};

export function assetFor(id: string): Asset {
  return Object.hasOwn(CATALOGUE, id)
    ? CATALOGUE[id as AssetId]
    : MISSING_ASSET;
}
