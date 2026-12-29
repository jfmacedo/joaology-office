import type { Asset } from './common.ts';
import { seatShell, shelfFrame, tubChair, wheelBase } from './common.ts';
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
  halo,
  keyboard,
  laptop,
  leaf,
  monitor,
  mug,
  penCup,
  repeat,
  sphere,
  trailing,
  woodTop,
  type Part,
  type Triple,
} from './parts.ts';

/** A brass lamp with a green glass shade. */
const bankersLamp = ([x, y, z]: Triple): Part[] => [
  cylinder([x, y, z], 0.085, 0.02, P.brass, 0),
  cylinder([x, y + 0.02, z], 0.012, 0.24, P.brass, 0),
  box([x, y + 0.24, z], [0.3, 0.09, 0.15], P.emerald, 0.04),
  glow(box([x, y + 0.232, z], [0.24, 0.01, 0.1], P.light, 0)),
];

/** A wide desk used from +Z, with a lit panel towards visitors. */
const executiveDesk = (panel: string, screens: readonly Part[]): Part[] => [
  ...woodTop([0, 0.7, 0], [2.4, 0.08, 1.1], 'walnut'),
  box([0, 0.06, -0.3], [2.28, 0.64, 0.36], panel, 0.02),
  ...[-0.86, 0.86].flatMap((x) => [
    box([x, 0.06, 0.1], [0.52, 0.64, 0.84], panel, 0.02),
    ...[0.14, 0.42].map((y) =>
      box([x, y + 0.12, 0.525], [0.2, 0.022, 0.02], P.brass, 0),
    ),
  ]),
  box([0, 0, -0.02], [2.16, 0.07, 0.86], P.walnutDark, 0),
  // Brass outline on the visitors' side.
  ...[0.1, 0.62].map((y) =>
    box([0, y, -0.485], [2.12, 0.018, 0.012], P.brass, 0),
  ),
  ...[-1.05, 1.05].map((x) =>
    box([x, 0.1, -0.485], [0.018, 0.53, 0.012], P.brass, 0),
  ),
  glow(box([0, 0.045, -0.47], [2.16, 0.02, 0.02], P.light, 0)),
  halo([0, 0.05, -0.5], [1.9, 0.02], 0.5, P.warmGlow),
  ...screens,
  box([0, 0.782, 0.24], [0.86, 0.006, 0.38], P.charcoal, 0),
  ...keyboard([-0.05, 0.788, 0.24]),
];

const highBackChair = (color: string, shade: string, arms: string): Part[] => [
  ...wheelBase,
  box([0, 0.42, 0.02], [0.6, 0.13, 0.58], color, 0.05),
  box([0, 0.54, -0.25], [0.58, 0.72, 0.12], color, 0.05, [-0.1, 0, 0]),
  // Stitched channels.
  ...repeat(5, (i) => [
    box(
      [0, 0.62 + i * 0.12, -0.195 - i * 0.012],
      [0.5, 0.014, 0.03],
      shade,
      0,
      [-0.1, 0, 0],
    ),
  ]),
  ...[-1, 1].flatMap((side) => [
    box([side * 0.31, 0.62, 0], [0.07, 0.05, 0.4], arms, 0.02),
    box([side * 0.31, 0.46, 0.1], [0.03, 0.17, 0.04], P.charcoal, 0),
  ]),
];

const ornament = ([x, y, z]: Triple, kind: number): Part[] => {
  switch (kind % 4) {
    case 0:
      return [
        cylinder([x, y, z], 0.05, 0.02, P.brass, 0),
        cylinder([x, y + 0.03, z], 0.085, 0.02, P.brass, 0, [
          Math.PI / 2,
          0,
          0,
        ]),
        sphere([x, y + 0.02, z], [0.09, 0.09, 0.09], P.brass),
      ];
    case 1:
      return [P.cream, P.linen, P.forest].map((color, i) =>
        box(
          [x - 0.07 + i * 0.06, y, z],
          [0.05, 0.22 - i * 0.02, 0.17],
          color,
          0,
        ),
      );
    case 2:
      return [
        cylinder([x, y, z], 0.06, 0.13, P.terracotta, 0.02),
        cylinder([x, y + 0.13, z], 0.03, 0.06, P.terracotta, 0),
      ];
    default:
      return deskPlant([x, y, z], P.brass, 0.7);
  }
};

const planter = (width: number, body: string): Part[] => [
  box([0, 0, 0], [width, 0.46, 0.48], body, 0.025),
  box([0, 0.44, 0], [width - 0.12, 0.03, 0.36], P.walnutDark, 0),
];

export const EXECUTIVE = {
  // CEO office
  'executive-desk': {
    name: 'Walnut executive desk',
    footprint: { width: 2.4, depth: 1.1 },
    parts: [
      ...executiveDesk(P.walnut, [
        // A plain all-in-one computer.
        box([0, 0.78, -0.2], [0.24, 0.015, 0.2], P.steel, 0),
        box([0, 0.78, -0.23], [0.07, 0.2, 0.03], P.steel, 0),
        box([0, 0.9, -0.19], [0.74, 0.44, 0.035], '#d5d9dd', 0.015),
        glow(box([0, 0.96, -0.17], [0.7, 0.36, 0.008], '#35527a', 0)),
        glow(box([-0.12, 1.0, -0.164], [0.34, 0.24, 0.006], '#7fa7cf', 0)),
      ]),
      ...bankersLamp([-0.95, 0.78, -0.22]),
      box([0.8, 0.78, 0.1], [0.24, 0.04, 0.32], P.forest, 0, [0, -0.15, 0]),
      box([0.8, 0.82, 0.1], [0.22, 0.02, 0.29], P.cream, 0, [0, -0.1, 0]),
      ...penCup([0.62, 0.78, -0.26]),
      ...mug([-0.62, 0.78, 0.2], P.forest),
    ],
  },
  'executive-chair': {
    name: 'Brown leather executive chair',
    footprint: { width: 0.75, depth: 0.75 },
    seat: true,
    parts: highBackChair(P.leather, P.leatherDark, P.walnutDark),
  },
  'visitor-chair': {
    name: 'Cream visitor chair with brass frame',
    footprint: { width: 0.64, depth: 0.64 },
    seat: true,
    parts: [
      ...[-0.27, 0.27].flatMap((x) => [
        box([x, 0, 0], [0.03, 0.03, 0.56], P.brass, 0),
        box([x, 0, 0.27], [0.03, 0.64, 0.03], P.brass, 0),
        box([x, 0.62, 0.02], [0.05, 0.04, 0.52], P.brass, 0),
        box([x, 0.4, -0.23], [0.03, 0.4, 0.03], P.brass, 0, [-0.12, 0, 0]),
      ]),
      box([0, 0, -0.27], [0.56, 0.03, 0.03], P.brass, 0),
      box([0, 0.38, 0.02], [0.5, 0.11, 0.5], P.cream, 0.04),
      box([0, 0.5, -0.21], [0.5, 0.42, 0.09], P.cream, 0.04, [-0.12, 0, 0]),
    ],
  },
  'lit-bookcase': {
    name: 'Walnut bookcase with warm lighting',
    footprint: { width: 0.95, depth: 0.4 },
    parts: [
      box([0, 0, -0.16], [0.95, 2.36, 0.04], P.walnut, 0),
      ...[-0.45, 0.45].map((x) =>
        box([x, 0, 0], [0.05, 2.36, 0.36], P.walnutDark, 0),
      ),
      box([0, 2.31, 0], [0.95, 0.05, 0.38], P.walnutDark, 0),
      box([0, 0, 0.01], [0.86, 0.62, 0.34], P.walnut, 0),
      box([0, 0.03, 0.18], [0.012, 0.56, 0.01], P.walnutDark, 0),
      ...[-0.04, 0.04].map((x) =>
        box([x, 0.28, 0.185], [0.015, 0.12, 0.015], P.brass, 0),
      ),
      ...repeat(4, (i) => {
        const y = 0.62 + i * 0.425;
        return [
          box([0, y, 0.01], [0.86, 0.035, 0.34], P.walnutDark, 0),
          glow(box([0, y + 0.41, -0.125], [0.8, 0.012, 0.02], P.light, 0)),
          halo([0, y + 0.33, -0.136], [0.6, 0.1], 0.16, P.warmGlow, true),
          ...ornament([-0.2, y + 0.035, 0.03], i),
          ...ornament([0.2, y + 0.035, 0.03], i + 1),
        ];
      }),
    ],
  },
  'dublin-panorama': {
    name: 'Framed panorama inspired by Dublin',
    footprint: null,
    parts: [
      box([0, 0, 0.03], [2.15, 0.96, 0.05], P.charcoal, 0),
      ...[-0.55, 0.55].flatMap((x) => [
        cylinder([x, 1.1, 0.08], 0.05, 0.02, P.brass, 0),
        halo([x, 1.02, 0.012], [0.1, 0.1], 0.3, P.warmGlow, true),
      ]),
    ],
  },
  'marble-table': {
    name: 'Round marble-style coffee table',
    footprint: { width: 1, depth: 1 },
    parts: [
      cylinder([0, 0.02, 0], 0.4, 0.03, P.brass, 0),
      cylinder([0, 0.05, 0], 0.36, 0.005, P.sand, 0),
      ...repeat(4, (i) => [
        cylinder(
          [
            Math.sin(i * 1.571 + 0.8) * 0.39,
            0,
            Math.cos(i * 1.571 + 0.8) * 0.39,
          ],
          0.014,
          0.36,
          P.brass,
          0,
        ),
      ]),
      cylinder([0, 0.35, 0], 0.48, 0.02, P.brass, 0),
      cylinder([0, 0.365, 0], 0.49, 0.04, P.marble, 0.012),
      ...[0.5, 1.9, 3.4].map((angle, i) =>
        box(
          [Math.sin(angle) * 0.18, 0.405, Math.cos(angle) * 0.18],
          [0.36, 0.002, 0.012],
          '#cfc9c2',
          0,
          [0, angle + i, 0],
        ),
      ),
      box([0.14, 0.406, 0.16], [0.3, 0.035, 0.22], P.forest, 0, [0, 0.4, 0]),
      cylinder([-0.12, 0.406, -0.1], 0.07, 0.12, P.charcoal, 0.02),
      ...foliage(7, [-0.12, 0.5, -0.1], 0.18, 0.07, 1.2),
      // White orchid.
      ...repeat(9, (i) => [
        sphere(
          [
            -0.12 + Math.sin(i * 0.5) * 0.12,
            0.68 + i * 0.022,
            -0.1 + ((i % 3) - 1) * 0.035,
          ],
          [0.075, 0.075, 0.075],
          P.white,
        ),
      ]),
    ],
  },
  'arc-lamp': {
    name: 'Brass arc lamp',
    footprint: { width: 0.45, depth: 0.45 },
    overhang: 1.2,
    parts: [
      cylinder([0, 0, 0], 0.21, 0.05, P.charcoal, 0),
      cylinder([0, 0.04, 0], 0.016, 1.4, P.brass, 0),
      ...repeat(9, (i) => {
        const angle = (i + 0.5) * (Math.PI / 9);
        return [
          box(
            [
              0,
              1.43 + Math.sin(angle) * 0.5 - 0.1,
              0.5 - Math.cos(angle) * 0.5,
            ],
            [0.028, 0.2, 0.028],
            P.brass,
            0,
            [angle, 0, 0],
          ),
        ];
      }).slice(0, -1),
      cylinder([0, 1.36, 0.98], 0.19, 0.2, P.brass, 0.09),
      glow(cylinder([0, 1.35, 0.98], 0.15, 0.02, P.light, 0)),
      halo([0, 0.06, 0.98], [0.2, 0.2], 0.75, P.warmGlow),
    ],
  },
  'plant-gold': {
    name: 'Large plant in a brass planter',
    footprint: { width: 0.55, depth: 0.55 },
    overhang: 0.5,
    parts: [
      cylinder([0, 0, 0], 0.25, 0.46, P.brass, 0.02),
      cylinder([0, 0.44, 0], 0.22, 0.03, P.walnutDark, 0),
      ...foliage(20, [0, 0.45, 0], 1.05, 0.24, 0.85),
    ],
  },

  // Finance
  'finance-desk': {
    name: 'Green executive desk with two monitors',
    footprint: { width: 2.4, depth: 1.1 },
    parts: [
      ...executiveDesk(P.forest, [
        ...monitor([-0.36, 0.78, -0.18], 0.64, 0.12, '#4fae80'),
        ...monitor([0.32, 0.78, -0.18], 0.64, -0.12, '#4fae80'),
      ]),
      ...bankersLamp([-0.98, 0.78, -0.2]),
      box([0.92, 0.78, 0.08], [0.24, 0.04, 0.32], P.emerald, 0, [0, 0.2, 0]),
      ...penCup([0.88, 0.78, -0.24]),
    ],
  },
  'finance-chair': {
    name: 'Dark green executive chair',
    footprint: { width: 0.75, depth: 0.75 },
    seat: true,
    parts: highBackChair(P.forest, '#193b2b', P.brass),
  },
  'oval-table': {
    name: 'Oval walnut meeting table',
    footprint: { width: 1.9, depth: 1 },
    parts: [
      ...[-0.45, 0.45].flatMap((x) => [
        cylinder([x, 0, 0], 0.24, 0.03, P.brass, 0),
        cylinder([x, 0.02, 0], 0.05, 0.68, P.brass, 0),
        cylinder([x, 0.7, 0], 0.5, 0.055, P.walnut, 0.02),
      ]),
      box([0, 0.7, 0], [0.9, 0.055, 1], P.walnut, 0),
      cylinder([0, 0.755, 0], 0.17, 0.02, P.brass, 0),
      ...deskPlant([0, 0.775, 0], P.white, 1.1),
    ],
  },
  'dining-chair': {
    name: 'Upholstered chair with brass legs',
    footprint: { width: 0.56, depth: 0.56 },
    seat: true,
    parts: [
      ...fourLegs(0.42, 0.42, 0.42, P.brass, 0.016),
      ...seatShell(ACCENT),
    ],
  },
  credenza: {
    name: 'Long credenza with lit base',
    footprint: { width: 2.8, depth: 0.45 },
    overhang: 0.2,
    parts: [
      box([0, 0, -0.02], [2.6, 0.08, 0.34], P.walnutDark, 0),
      box([0, 0.08, 0], [2.8, 0.62, 0.42], P.cream, 0.015),
      box([0, 0.7, 0], [2.8, 0.035, 0.45], P.marble, 0),
      ...repeat(5, (i) => [
        box(
          [-1.12 + i * 0.56, 0.11, 0.212],
          [0.54, 0.56, 0.014],
          i % 2 === 1 ? ACCENT : P.cream,
          0,
        ),
        box([-0.93 + i * 0.56, 0.34, 0.225], [0.018, 0.14, 0.014], P.brass, 0),
      ]),
      glow(box([0, 0.06, 0.18], [2.6, 0.018, 0.02], P.light, 0)),
      halo([0, 0.05, 0.25], [2.4, 0.02], 0.35, P.warmGlow),
      ...deskPlant([0.05, 0.735, -0.02], P.white, 1.1),
      ...trailing([0.12, 0.76, 0.24], 0.45),
      ...[P.terracotta, P.charcoal, P.cream].map((color, i) =>
        box(
          [0.62, 0.735 + i * 0.035, 0],
          [0.3 - i * 0.02, 0.035, 0.22],
          color,
          0,
        ),
      ),
      ...ornament([1.1, 0.735, 0], 0),
    ],
  },
  'slat-panel': {
    name: 'Wooden slats with warm light',
    footprint: null,
    parts: [
      box([0, 0, 0.015], [1, 2.36, 0.03], P.walnutDark, 0),
      ...repeat(10, (i) => [
        box([-0.45 + i * 0.1, 0.02, 0.05], [0.055, 2.32, 0.05], P.oak, 0),
      ]),
      ...[0.03, 2.3].map((y) =>
        glow(box([0, y, 0.035], [0.98, 0.03, 0.02], P.light, 0)),
      ),
      halo([0, 0.2, 0.034], [0.7, 0.04], 0.42, P.warmGlow, true),
      halo([0, 2.1, 0.034], [0.7, 0.04], 0.36, P.warmGlow, true),
    ],
  },

  // Boardroom
  'conference-table': {
    name: 'Ivory conference table for twelve',
    footprint: { width: 5.5, depth: 1.6 },
    parts: [
      ...[-1.6, 1.6].flatMap((x) => [
        box([x, 0, 0], [0.9, 0.04, 0.9], P.charcoal, 0),
        box([x, 0.03, 0], [0.5, 0.65, 0.5], P.charcoal, 0.03),
      ]),
      ...[-1.95, 1.95].map((x) =>
        cylinder([x, 0.67, 0], 0.8, 0.075, P.marble, 0.03),
      ),
      box([0, 0.67, 0], [3.9, 0.075, 1.6], P.marble, 0.03),
      // Power outlets.
      ...[-1.35, 1.35].flatMap((x) => [
        box([x, 0.745, 0], [0.56, 0.008, 0.16], P.charcoal, 0),
        ...[-0.15, 0, 0.15].map((dx) =>
          box([x + dx, 0.75, 0], [0.09, 0.008, 0.08], P.slate, 0),
        ),
      ]),
      // Tray with a carafe and glasses.
      cylinder([0, 0.745, 0], 0.27, 0.018, P.brass, 0),
      glass(cylinder([-0.06, 0.763, -0.02], 0.07, 0.24, '#bcd9e2', 0.03)),
      ...[0, 1, 2].map((i) =>
        glass(
          cylinder(
            [0.1 + (i % 2) * 0.08, 0.763, -0.1 + i * 0.1],
            0.032,
            0.1,
            '#bcd9e2',
            0,
          ),
        ),
      ),
      ...laptop([2.25, 0.745, 0.3], '#a06bc4'),
      ...[-2.2, -0.75, 0.75].map((x, i) =>
        box(
          [x, 0.745, i % 2 === 0 ? 0.5 : -0.5],
          [0.22, 0.012, 0.3],
          P.cream,
          0,
          [0, 0.1 - i * 0.1, 0],
        ),
      ),
    ],
  },
  'meeting-chair': {
    name: 'Upholstered conference chair',
    footprint: { width: 0.6, depth: 0.6 },
    seat: true,
    parts: [
      ...wheelBase,
      box([0, 0.42, 0.03], [0.52, 0.1, 0.48], ACCENT, 0.045),
      box([0, 0.5, -0.22], [0.5, 0.5, 0.08], ACCENT, 0.04, [-0.14, 0, 0]),
      ...[-1, 1].map((side) =>
        box(
          [side * 0.25, 0.46, -0.08],
          [0.06, 0.24, 0.32],
          ACCENT,
          0.03,
          [-0.2, 0, 0],
        ),
      ),
    ],
  },
  'planter-dark': {
    name: 'Long charcoal planter',
    footprint: { width: 2.4, depth: 0.5 },
    overhang: 0.35,
    parts: [
      ...planter(2.4, P.charcoal),
      ...repeat(5, (i) =>
        foliage(
          i % 2 === 0 ? 11 : 9,
          [-0.92 + i * 0.46, 0.45, 0],
          i % 2 === 0 ? 0.62 : 0.4,
          i % 2 === 0 ? 0.17 : 0.12,
          0.95,
        ),
      ),
      ...repeat(9, (i) =>
        trailing([-1 + i * 0.25, 0.46, 0.25], 0.1 + (i % 3) * 0.08, i),
      ),
      glow(box([0, 0.01, 0.235], [2.3, 0.018, 0.02], P.light, 0)),
      halo([0, 0.05, 0.27], [2.1, 0.02], 0.35, P.warmGlow),
    ],
  },
  'planter-box': {
    name: 'Long wooden planter with soft light',
    footprint: { width: 2.4, depth: 0.5 },
    overhang: 0.3,
    parts: [
      ...planter(2.4, P.oak),
      ...[0.15, 0.3].map((y) =>
        box([0, y, 0], [2.404, 0.008, 0.484], P.oakDark, 0),
      ),
      ...repeat(7, (i) =>
        foliage(
          12,
          [-0.96 + i * 0.32, 0.45, 0],
          0.4 + (i % 2) * 0.08,
          0.13,
          1.15,
        ),
      ),
      glow(box([0, 0.41, 0.245], [2.3, 0.018, 0.012], P.light, 0)),
      halo([0, 0.05, 0.27], [2.1, 0.02], 0.4, P.warmGlow),
    ],
  },
  armchair: {
    name: 'Round armchair',
    footprint: { width: 0.9, depth: 0.9 },
    seat: true,
    parts: tubChair(P.walnut),
  },
  'low-bookshelf': {
    name: 'Low bookshelf',
    footprint: { width: 1.8, depth: 0.4 },
    overhang: 0.2,
    parts: [
      ...shelfFrame(1.8, 0.84, 2),
      ...repeat(2, (i) => books([-0.84, 0.09 + i * 0.37, 0.02], 1.68, i + 3)),
      ...deskPlant([-0.6, 0.83, 0], P.white, 1.1),
      ...trailing([-0.52, 0.86, 0.21], 0.35),
      box([0.5, 0.83, 0.02], [0.3, 0.05, 0.22], ACCENT, 0, [0, 0.2, 0]),
      box([0.5, 0.88, 0.02], [0.27, 0.04, 0.2], P.cream, 0, [0, -0.1, 0]),
    ],
  },
  'plant-tall': {
    name: 'Tall leafy plant',
    footprint: { width: 0.5, depth: 0.5 },
    overhang: 0.45,
    parts: [
      cylinder([0, 0, 0], 0.22, 0.42, P.stone, 0.03),
      cylinder([0, 0.4, 0], 0.19, 0.03, P.walnutDark, 0),
      ...foliage(18, [0, 0.4, 0], 0.92, 0.2, 0.85),
    ],
  },
  'plant-bush': {
    name: 'Broad-leaved plant',
    footprint: { width: 0.6, depth: 0.6 },
    overhang: 0.35,
    parts: [
      cylinder([0, 0, 0], 0.25, 0.34, ACCENT, 0.03),
      cylinder([0, 0.32, 0], 0.22, 0.03, P.walnutDark, 0),
      cylinder([0, 0.33, 0], 0.02, 0.35, P.walnut, 0),
      ...foliage(16, [0, 0.36, 0], 0.55, 0.22, 1.2),
      ...foliage(9, [0, 0.62, 0], 0.42, 0.18, 1.1),
    ],
  },
  'tree-bench': {
    name: 'Indoor tree with round upholstered seating',
    footprint: { width: 2.2, depth: 2.2 },
    overhang: 0.35,
    seat: true,
    parts: [
      cylinder([0, 0, 0], 1, 0.32, P.oak, 0),
      ...repeat(44, (i) => {
        const angle = (i / 44) * Math.PI * 2;
        return [
          box(
            [Math.sin(angle) * 1.01, 0.03, Math.cos(angle) * 1.01],
            [0.07, 0.29, 0.03],
            P.oakDark,
            0,
            [0, angle, 0],
          ),
        ];
      }),
      cylinder([0, 0.32, 0], 1.06, 0.14, ACCENT, 0.05),
      cylinder([0, 0.4, 0], 0.6, 0.26, P.linen, 0.05),
      cylinder([0, 0.64, 0], 0.5, 0.03, P.walnutDark, 0),
      ...repeat(10, (i) => {
        const angle = (i / 10) * Math.PI * 2;
        return [
          box(
            [Math.sin(angle) * 0.7, 0.46, Math.cos(angle) * 0.7],
            [0.36, 0.3, 0.1],
            i % 2 === 0 ? P.cream : ACCENT,
            0.045,
            [0, angle, 0],
          ),
        ];
      }),
      halo([0, 0.05, 0], [1.5, 1.5], 0.7, P.warmGlow),
      cylinder([0, 0.64, 0], 0.1, 1.1, '#7a5638', 0.02),
      ...repeat(5, (i) => {
        const angle = i * 1.257;
        return [
          box(
            [Math.sin(angle) * 0.24, 1.35, Math.cos(angle) * 0.24],
            [0.06, 0.62, 0.06],
            '#7a5638',
            0,
            [0.65 * Math.cos(angle), 0, -0.65 * Math.sin(angle)],
          ),
        ];
      }),
      // Dark core with real leaves around it.
      sphere([0, 1.5, 0], [1.3, 0.9, 1.3], '#2c6a3b'),
      sphere([0.25, 1.85, 0.1], [0.95, 0.75, 0.95], '#33753f'),
      ...repeat(210, (i) => {
        const share = (i + 0.5) / 210;
        const yaw = i * 2.4;
        const height = 1 - 2 * share;
        const ring = Math.sqrt(1 - height * height);
        const lumps = 0.88 + 0.16 * Math.sin(i * 1.9);
        return [
          leaf(
            [
              Math.sin(yaw) * ring * 0.78 * lumps,
              1.98 + height * 0.58 * lumps,
              Math.cos(yaw) * ring * 0.78 * lumps,
            ],
            0.3,
            0.16,
            0.7,
            1.1 - height * 0.9,
            yaw + Math.sin(i) * 0.5,
            ['#3f8a46', '#5ca24d', '#2f7340', '#78b356'][i % 4]!,
          ),
        ];
      }),
      ...repeat(26, (i) => {
        const yaw = i * 2.4;
        const height = 0.85 - (1.6 * i) / 26;
        const ring = Math.sqrt(1 - height * height) * 0.92;
        return [
          glow(
            sphere(
              [
                Math.sin(yaw) * ring,
                1.95 + height * 0.62,
                Math.cos(yaw) * ring,
              ],
              [0.05, 0.05, 0.05],
              '#ffe3a3',
            ),
          ),
        ];
      }),
    ],
  },
} as const satisfies Record<string, Asset>;
