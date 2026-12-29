import type { Asset } from './common.ts';
import { standFeet, stoolLegs } from './common.ts';
import { DISPLAY_SIZES, type DisplayId } from './displays.ts';
import {
  ACCENT,
  PALETTE as P,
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
  laptop,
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

/** How far the picture sits in front of the wall. */
export const DISPLAY_FACE = 0.092;

/** The frame of a wall display. Its picture is added by Signs.tsx. */
function display(
  id: DisplayId,
  name: string,
  frame: string,
  light?: string,
): Asset {
  const [width, height] = DISPLAY_SIZES[id];
  const edge = 0.04;
  return {
    name,
    footprint: null,
    parts: [
      box(
        [0, -edge, 0.045],
        [width + edge * 2, height + edge * 2, 0.085],
        frame,
        0,
      ),
      ...(light
        ? [
            halo(
              [0, height / 2, 0.02],
              [width + 0.1, height + 0.1],
              0.34,
              light,
              true,
            ),
          ]
        : []),
    ],
  };
}

/** A display on wheels. Its picture is added by Signs.tsx. */
function mobileDisplay(id: DisplayId, name: string, frame: string): Asset {
  const [width, height] = DISPLAY_SIZES[id];
  return {
    name,
    footprint: { width: width + 0.1, depth: 0.55 },
    parts: [
      ...[-1, 1].flatMap((side) => {
        const x = side * (width / 2 - 0.25);
        return [
          box([x, 0.06, 0], [0.06, 0.75, 0.05], P.charcoal, 0),
          box([x, 0.06, 0], [0.07, 0.05, 0.5], P.charcoal, 0),
          ...[-0.22, 0.22].map((z) =>
            sphere([x, 0, z], [0.07, 0.07, 0.07], P.ink),
          ),
        ];
      }),
      box([0, 0.3, 0], [width - 0.5, 0.04, 0.04], P.charcoal, 0),
      box([0, 0.72, 0.02], [width + 0.08, height + 0.08, 0.06], frame, 0),
    ],
  };
}

/** Height and depth of the picture on a mobile display. */
export const MOBILE_FACE = { y: 0.76, z: 0.054 } as const;

const devStation = (x: number): Part[] => [
  ...monitor([x - 0.3, 0.76, 0.2], 0.56, 0.14, '#8a63e0'),
  ...monitor([x + 0.28, 0.76, 0.2], 0.56, -0.14, '#5b7fe0'),
  ...keyboard([x - 0.05, 0.76, 0.52]),
];

const devSide: Part[] = [
  ...devStation(-1.4),
  ...devStation(1.4),
  ...mug([-0.75, 0.76, 0.5], P.purple),
  ...penCup([0.72, 0.76, 0.3]),
  // The middle place is free for someone new.
  box([0, 0.76, 0.48], [0.5, 0.006, 0.34], P.slate, 0),
];

const deskLamp = ([x, y, z]: Triple, lean: number): Part[] => [
  cylinder([x, y, z], 0.07, 0.02, P.brass, 0),
  box([x, y + 0.01, z], [0.018, 0.34, 0.018], P.brass, 0, [0, 0, lean]),
  cylinder([x - lean * 0.45, y + 0.3, z], 0.08, 0.09, P.brass, 0.03),
  glow(cylinder([x - lean * 0.45, y + 0.29, z], 0.065, 0.015, P.light, 0)),
  halo([x - lean * 0.45, y + 0.004, z], [0.05, 0.05], 0.22, P.warmGlow),
];

/** Blue monitor for the security desk, facing +Z before turning. */
const securityStation = (x: number, z: number, turn: number): Part[] => {
  const place = (along: number, out: number): readonly [number, number] => [
    x + Math.cos(turn) * along + Math.sin(turn) * out,
    z - Math.sin(turn) * along + Math.cos(turn) * out,
  ];
  const flat: Triple = [0, turn, 0];
  const at = (along: number, y: number, out: number): Triple => {
    const [px, pz] = place(along, out);
    return [px, y, pz];
  };
  return [
    box(at(0, 0.68, 0), [1.66, 0.06, 0.72], P.slate, 0.02, flat),
    box(at(0, 0.1, -0.3), [1.5, 0.58, 0.05], P.charcoal, 0, flat),
    ...[-0.7, 0.7].map((along) =>
      box(at(along, 0, 0), [0.1, 0.68, 0.62], P.charcoal, 0, flat),
    ),
    glow(box(at(0, 0.64, 0.32), [1.46, 0.018, 0.02], P.blueGlow, 0, flat)),
    ...[-1, 0, 1].flatMap((side) => {
      const [mx, mz] = place(side * 0.45, side === 0 ? -0.2 : -0.14);
      return monitor([mx, 0.74, mz], 0.47, turn - side * 0.3, '#2fb4dc');
    }),
    box(at(-0.05, 0.74, 0.18), [0.42, 0.018, 0.14], P.charcoal, 0, flat),
    box(at(0.27, 0.74, 0.18), [0.06, 0.025, 0.1], P.charcoal, 0, flat),
  ];
};

const rack = (lights: readonly string[]): Part[] => [
  box([0, 0, 0], [0.76, 2.1, 0.92], P.charcoal, 0.02),
  box([0, 0.1, 0.455], [0.66, 1.9, 0.02], '#12161f', 0),
  ...repeat(14, (i) => {
    const y = 0.15 + i * 0.131;
    return [
      box([0, y, 0.462], [0.6, 0.1, 0.02], P.graphite, 0),
      ...repeat(4, (j) => [
        glow(
          box(
            [-0.24 + j * 0.07, y + 0.04, 0.474],
            [0.035, 0.02, 0.006],
            lights[(i + j) % lights.length]!,
            0,
          ),
        ),
      ]),
      box([0.14, y + 0.045, 0.473], [0.24, 0.012, 0.006], '#171c27', 0),
    ];
  }),
  ...[-0.35, 0.35].map((x) =>
    glow(box([x, 0.1, 0.468], [0.012, 1.9, 0.01], P.blueGlow, 0)),
  ),
  halo([0, 0.05, 0.6], [0.6, 0.05], 0.4, P.blueGlow),
];

const phoneBooth: Part[] = [
  box([0, 0, 0], [1.1, 0.06, 1.05], P.charcoal, 0),
  box([0, 0.06, -0.49], [1.1, 2.05, 0.07], P.slate, 0),
  ...[-0.515, 0.515].map((x) =>
    box([x, 0.06, 0], [0.07, 2.05, 1.05], P.slate, 0),
  ),
  box([0, 2.05, 0], [1.1, 0.1, 1.05], P.slate, 0.04),
  // Front frame and glass door.
  ...[-0.46, 0.46].map((x) =>
    box([x, 0.06, 0.5], [0.05, 1.99, 0.05], P.oak, 0),
  ),
  ...[0.06, 2.0].map((y) => box([0, y, 0.5], [0.94, 0.05, 0.05], P.oak, 0)),
  glass(box([0, 0.11, 0.5], [0.87, 1.89, 0.015], '#dfe9ee', 0)),
  box([0.36, 0.95, 0.53], [0.025, 0.26, 0.025], P.brass, 0),
  // Seat, small table and acoustic lining.
  box([0, 0.06, -0.25], [0.9, 0.38, 0.4], ACCENT, 0.03),
  box([0, 0.5, -0.43], [0.9, 0.5, 0.06], ACCENT, 0.02),
  box([-0.25, 0.72, 0.12], [0.4, 0.035, 0.4], P.oak, 0),
  glow(box([0, 2.03, 0], [0.5, 0.015, 0.3], P.light, 0)),
  halo([0, 0.07, 0.05], [0.4, 0.2], 0.28, P.warmGlow),
];

/** Bulbs on a cable that sags between two points. */
const lightString = (from: Triple, to: Triple, bulbs: number): Part[] =>
  repeat(bulbs * 2, (i) => {
    const t = i / (bulbs * 2 - 1);
    const at = (share: number): Triple => [
      from[0] + (to[0] - from[0]) * share,
      from[1] + (to[1] - from[1]) * share - Math.sin(Math.PI * share) * 0.35,
      from[2] + (to[2] - from[2]) * share,
    ];
    const [x, y, z] = at(t);
    return [
      sphere([x, y, z], [0.025, 0.025, 0.025], P.ink),
      ...(i % 2 === 1
        ? [glow(sphere([x, y - 0.07, z], [0.075, 0.085, 0.075], '#ffe3a3'))]
        : []),
    ];
  });

export const STUDIO = {
  // Wall displays
  'presentation-screen': display(
    'presentation-screen',
    'Large presentation display',
    P.charcoal,
    P.warmGlow,
  ),
  'security-wall': display(
    'security-wall',
    'Security video wall with demo data',
    '#14171d',
    P.blueGlow,
  ),
  'finance-dashboard': display(
    'finance-dashboard',
    'Finance dashboard with demo data',
    P.brass,
    P.warmGlow,
  ),
  'development-dashboard': display(
    'development-dashboard',
    'Development dashboard with demo data',
    '#1a1730',
    P.purpleGlow,
  ),
  'sprint-board': display(
    'sprint-board',
    'Sprint board with blank notes',
    '#4b3a86',
  ),
  'architecture-board': display(
    'architecture-board',
    'Software architecture illustration',
    P.oak,
  ),
  'methodology-board': display(
    'methodology-board',
    'Research methodology board',
    '#0f7472',
  ),
  'knowledge-board': display(
    'knowledge-board',
    'Knowledge map with invented topics',
    P.oak,
  ),
  'operations-dashboard': display(
    'operations-dashboard',
    'Operations dashboard with demo data',
    P.charcoal,
  ),
  'calendar-board': display(
    'calendar-board',
    'Schedule board with an example week',
    P.oak,
  ),
  'task-board': display('task-board', 'Task organisation board', P.oak),
  'planning-board': display(
    'planning-board',
    'Educational planning board',
    P.oak,
  ),
  'digital-whiteboard': display(
    'digital-whiteboard',
    'Large digital teaching board',
    P.charcoal,
  ),
  'mobile-display': mobileDisplay(
    'mobile-display',
    'Mobile presentation display',
    P.charcoal,
  ),
  'mobile-whiteboard': mobileDisplay(
    'mobile-whiteboard',
    'Mobile whiteboard',
    P.steel,
  ),

  // Development and Research
  'developer-table': {
    name: 'Shared developer table with four stations',
    footprint: { width: 4.2, depth: 1.6 },
    parts: [
      ...woodTop([0, 0.69, 0], [4.2, 0.07, 1.6]),
      ...[-1.95, 0, 1.95].flatMap((x) => [
        ...[-0.7, 0.7].map((z) => box([x, 0, z], [0.06, 0.7, 0.06], P.ink, 0)),
        box([x, 0.64, 0], [0.06, 0.05, 1.46], P.ink, 0),
      ]),
      box([0, 0.76, 0], [3.9, 0.34, 0.035], P.slate, 0),
      box([0, 0.755, 0], [4, 0.012, 0.1], P.charcoal, 0),
      ...devSide,
      ...halfTurn(devSide),
      ...[-0.72, 0.72].flatMap((x) => deskPlant([x, 0.76, 0.14], P.white, 1.2)),
    ],
  },
  'research-table': {
    name: 'High collaborative research table',
    footprint: { width: 2.3, depth: 1.2 },
    parts: [
      ...woodTop([0, 0.93, 0], [2.3, 0.07, 1.2]),
      ...[-1.02, 1.02].flatMap((x) => [
        ...[-0.5, 0.5].map((z) => box([x, 0, z], [0.06, 0.94, 0.06], P.ink, 0)),
        box([x, 0, 0], [0.06, 0.06, 1.04], P.ink, 0),
      ]),
      box([0, 0.86, 0], [2, 0.06, 0.06], P.ink, 0),
      ...laptop([-0.62, 1, 0.22], '#5fb7c9'),
      ...deskPlant([0.05, 1, -0.05], P.charcoal, 1.6),
      ...penCup([-0.25, 1, -0.3]),
      ...[
        [0.55, 0.25, 0.2, P.white],
        [0.75, -0.2, -0.3, P.cream],
        [0.42, -0.32, 0.5, '#d6ecd2'],
        [-0.7, -0.35, 0.1, '#ffe9a8'],
      ].map(([x, z, turn, color], i) =>
        box(
          [x as number, 1 + i * 0.002, z as number],
          [0.22, 0.006, 0.3],
          color as string,
          0,
          [0, turn as number, 0],
        ),
      ),
    ],
  },
  'research-desk': {
    name: 'Research desk with warm lamp',
    footprint: { width: 1.5, depth: 0.75 },
    parts: [
      ...woodTop([0, 0.7, 0], [1.5, 0.06, 0.75]),
      box([0.5, 0, 0], [0.4, 0.7, 0.64], P.charcoal, 0),
      ...[0.36, 0.58].map((y) =>
        box([0.5, y, 0.325], [0.16, 0.018, 0.014], P.brass, 0),
      ),
      ...[-0.3, 0.3].map((z) =>
        box([-0.69, 0, z], [0.05, 0.7, 0.05], P.ink, 0),
      ),
      ...monitor([0.02, 0.76, -0.16], 0.66, 0, '#3fb3ae'),
      ...keyboard([0, 0.76, 0.16]),
      ...deskLamp([-0.58, 0.76, -0.2], -0.25),
      box([0.55, 0.76, 0.1], [0.2, 0.04, 0.27], ACCENT, 0, [0, 0.2, 0]),
      ...mug([0.55, 0.76, -0.2]),
    ],
  },
  'coffee-cabinet': {
    name: 'Refreshment cabinet with coffee machine',
    footprint: { width: 1.8, depth: 0.45 },
    overhang: 0.2,
    parts: [
      box([0, 0, -0.02], [1.7, 0.07, 0.36], P.ink, 0),
      box([0, 0.07, 0], [1.8, 0.72, 0.42], P.cream, 0),
      box([0, 0.79, 0], [1.8, 0.04, 0.45], P.oak, 0),
      ...repeat(4, (i) => [
        box(
          [-0.66 + i * 0.44, 0.1, 0.212],
          [0.42, 0.66, 0.014],
          i === 3 ? ACCENT : P.cream,
          0,
        ),
        box([-0.51 + i * 0.44, 0.4, 0.224], [0.018, 0.14, 0.014], P.brass, 0),
      ]),
      box([-0.5, 0.83, -0.02], [0.32, 0.36, 0.34], P.charcoal, 0.03),
      box([-0.5, 0.96, 0.12], [0.2, 0.1, 0.08], P.steel, 0),
      ...mug([-0.5, 0.84, 0.17]),
      ...[-0.1, 0.1, 0.3].flatMap((x, i) => [
        cylinder(
          [x, 0.83, 0],
          0.065,
          0.16,
          [P.walnut, P.sand, P.terracotta][i]!,
          0,
        ),
        cylinder([x, 0.99, 0], 0.068, 0.025, P.oak, 0),
      ]),
      ...deskPlant([0.68, 0.83, -0.02], P.white, 1.1),
      ...trailing([0.72, 0.86, 0.23], 0.3),
    ],
  },
  pouf: {
    name: 'Upholstered pouf',
    footprint: { width: 0.72, depth: 0.72 },
    seat: true,
    parts: [
      cylinder([0, 0, 0], 0.35, 0.4, ACCENT, 0.13),
      cylinder([0, 0.2, 0], 0.352, 0.012, P.ink, 0),
    ],
  },
  'side-table': {
    name: 'Small side table',
    footprint: { width: 0.5, depth: 0.5 },
    parts: [
      cylinder([0, 0, 0], 0.17, 0.045, P.ink, 0),
      cylinder([0, 0.01, 0], 0.02, 0.48, P.ink, 0),
      cylinder([0, 0.48, 0], 0.25, 0.035, P.oak, 0.012),
      ...deskPlant([-0.06, 0.515, -0.04], P.white, 0.9),
      ...mug([0.12, 0.515, 0.08], ACCENT),
    ],
  },

  // Operations
  'operations-desk': {
    name: 'Operations desk with three monitors',
    footprint: { width: 2.1, depth: 0.85 },
    parts: [
      ...woodTop([0, 0.7, 0], [2.1, 0.06, 0.85]),
      box([-0.98, 0, 0], [0.06, 0.7, 0.72], P.white, 0),
      box([0.78, 0, 0], [0.42, 0.7, 0.72], P.white, 0.02),
      ...[0.2, 0.43].map((y) =>
        box([0.78, y + 0.1, 0.365], [0.18, 0.02, 0.014], P.slate, 0),
      ),
      box([-0.1, 0.32, -0.36], [1.7, 0.34, 0.03], ACCENT, 0),
      ...[-1, 0, 1].flatMap((side) =>
        monitor(
          [side * 0.58, 0.76, -0.2 + Math.abs(side) * 0.05],
          0.56,
          -side * 0.25,
          '#5fa4ff',
        ),
      ),
      ...keyboard([-0.05, 0.76, 0.2]),
      ...mug([0.86, 0.76, 0.2], P.blue),
      ...penCup([-0.88, 0.76, 0.05]),
      box([0.55, 0.76, 0.22], [0.22, 0.03, 0.3], P.cream, 0, [0, -0.2, 0]),
    ],
  },

  // Cybersecurity and AI Core
  'security-desk': {
    name: 'Curved security desk with three stations',
    footprint: { width: 4.8, depth: 1.2 },
    parts: [
      ...securityStation(-1.56, 0.02, 0.24),
      ...securityStation(0, -0.17, 0),
      ...securityStation(1.56, 0.02, -0.24),
      halo([0, 0.05, 0.15], [4, 0.1], 0.6, P.blueGlow),
    ],
  },
  'security-chair': {
    name: 'Black mesh office chair',
    footprint: { width: 0.6, depth: 0.6 },
    seat: true,
    parts: [
      ...repeat(5, (i) => {
        const angle = (i * Math.PI * 2) / 5;
        return [
          box(
            [Math.sin(angle) * 0.14, 0.04, Math.cos(angle) * 0.14],
            [0.045, 0.035, 0.28],
            P.ink,
            0,
            [0, angle, 0],
          ),
        ];
      }),
      cylinder([0, 0.06, 0], 0.035, 0.38, P.ink, 0),
      box([0, 0.42, 0.02], [0.52, 0.09, 0.5], P.charcoal, 0.035),
      box([0, 0.52, -0.23], [0.48, 0.6, 0.05], '#3d4149', 0.02, [-0.12, 0, 0]),
      box([0, 0.72, -0.2], [0.44, 0.02, 0.05], P.ink, 0, [-0.12, 0, 0]),
      ...[-1, 1].flatMap((side) => [
        box([side * 0.28, 0.46, 0], [0.03, 0.2, 0.04], P.ink, 0),
        box([side * 0.28, 0.64, 0.02], [0.06, 0.03, 0.28], P.ink, 0),
      ]),
    ],
  },
  'server-rack': {
    name: 'Server rack with decorative lights',
    footprint: { width: 0.8, depth: 1 },
    parts: rack([P.blueGlow, P.cyanGlow, P.blueGlow, '#8ec5ff']),
  },
  'dark-shelf': {
    name: 'Charcoal storage shelf',
    footprint: { width: 1.7, depth: 0.42 },
    overhang: 0.2,
    parts: [
      box([0, 0, 0], [1.7, 0.45, 0.4], P.charcoal, 0),
      ...[-0.56, 0, 0.56].map((x) =>
        box([x, 0.04, 0.2], [0.53, 0.37, 0.014], P.graphite, 0),
      ),
      box([0, 0.45, 0], [1.7, 0.03, 0.42], P.oak, 0),
      box([0, 0.48, -0.18], [1.7, 0.6, 0.03], P.graphite, 0),
      ...[-0.83, 0, 0.83].map((x) =>
        box([x, 0.48, 0], [0.035, 0.6, 0.38], P.charcoal, 0),
      ),
      box([0, 1.06, 0], [1.7, 0.035, 0.4], P.charcoal, 0),
      ...repeat(8, (i) => [
        box(
          [-0.7 + i * 0.075, 0.48, 0.02],
          [0.06, 0.34 + (i % 3) * 0.03, 0.24],
          [P.cream, P.slate, P.blue, P.steel][i % 4]!,
          0,
        ),
      ]),
      cylinder([0.32, 0.48, 0], 0.06, 0.03, P.ink, 0),
      glow(sphere([0.32, 0.5, 0], [0.2, 0.2, 0.2], '#ff7a70')),
      ...deskPlant([0.5, 1.095, 0], P.white, 1.2),
      ...trailing([0.58, 1.12, 0.21], 0.4),
      glow(box([0, 0.012, 0.205], [1.6, 0.018, 0.012], P.blueGlow, 0)),
      halo([0, 0.05, 0.24], [1.5, 0.02], 0.4, P.blueGlow),
    ],
  },
  'light-strip': {
    name: 'Blue light strip for a wall',
    footprint: null,
    parts: [
      glow(box([0, 0, 0.02], [1.6, 0.03, 0.02], P.blueGlow, 0)),
      halo([0, -0.02, 0.012], [1.4, 0.04], 0.32, P.blueGlow, true),
    ],
  },
  'cable-channels': {
    name: 'Lit cable channels in the floor',
    footprint: null,
    parts: [
      ...repeat(5, (i) => {
        const x = -1.7 + i * 0.85;
        return [
          box([x, 0.02, -1.05], [0.1, 0.01, 0.9], P.charcoal, 0),
          glow(box([x, 0.03, -1.05], [0.02, 0.004, 0.9], P.cyanGlow, 0)),
        ];
      }),
      box([0, 0.02, -0.62], [3.5, 0.01, 0.1], P.charcoal, 0),
      glow(box([0, 0.03, -0.62], [3.4, 0.004, 0.02], P.cyanGlow, 0)),
      box([0, 0.02, -0.3], [0.1, 0.01, 0.6], P.charcoal, 0),
      glow(box([0, 0.03, -0.3], [0.02, 0.004, 0.6], P.cyanGlow, 0)),
    ],
  },
  'core-column': {
    name: 'AI Core sculpture (decorative)',
    footprint: { width: 1.3, depth: 1.3 },
    parts: [
      cylinder([0, 0, 0], 0.64, 0.1, P.charcoal, 0),
      glow(cylinder([0, 0.1, 0], 0.58, 0.015, P.cyanGlow, 0)),
      cylinder([0, 0.115, 0], 0.5, 0.12, P.charcoal, 0),
      ...repeat(4, (i) => {
        const y = 0.24 + i * 0.4;
        return [
          glow(
            cylinder([0, y, 0], 0.27, 0.3, i % 2 ? '#2f86f0' : '#45bdf2', 0),
          ),
          cylinder([0, y + 0.3, 0], 0.36 - i * 0.02, 0.09, '#dfe6ef', 0.02),
        ];
      }),
      ...repeat(6, (i) => [
        box(
          [Math.sin(i * 1.047) * 0.3, 0.2, Math.cos(i * 1.047) * 0.3],
          [0.035, 1.62, 0.035],
          P.charcoal,
          0,
          [0, i * 1.047, 0],
        ),
      ]),
      glow(sphere([0, 1.86, 0], [0.34, 0.34, 0.34], '#a5f1ff')),
      halo([0, 0.05, 0], [0.9, 0.9], 0.95, P.cyanGlow),
    ],
  },

  // Collaboration lounge
  'long-sofa': {
    name: 'Long sofa with cushions',
    footprint: { width: 2.8, depth: 0.95 },
    seat: true,
    parts: [
      ...fourLegs(2.5, 0.7, 0.14, P.walnut, 0.028),
      box([0, 0.13, 0], [2.8, 0.2, 0.92], P.linen, 0.05),
      box([0, 0.3, -0.36], [2.8, 0.48, 0.2], P.linen, 0.07),
      ...[-1.3, 1.3].map((x) =>
        box([x, 0.3, 0.02], [0.2, 0.32, 0.88], P.linen, 0.07),
      ),
      ...[-0.8, 0, 0.8].map((x) =>
        box([x, 0.32, 0.08], [0.78, 0.16, 0.7], P.cream, 0.05),
      ),
      ...[-1, -0.62, -0.2, 0.3, 0.68, 1.02].map((x, i) =>
        box(
          [x, 0.47, -0.12 + (i % 2) * 0.04],
          [0.38, 0.36, 0.13],
          i % 3 === 1 || i === 5 ? ACCENT : P.cream,
          0.05,
          [-0.3, (2.5 - i) * 0.08, 0],
        ),
      ),
    ],
  },
  'coffee-table-books': {
    name: 'Coffee table with books',
    footprint: { width: 0.8, depth: 0.8 },
    parts: [
      ...repeat(3, (i) => [
        cylinder(
          [Math.sin(i * 2.094) * 0.24, 0, Math.cos(i * 2.094) * 0.24],
          0.028,
          0.36,
          P.walnut,
          0,
        ),
      ]),
      cylinder([0, 0.35, 0], 0.4, 0.05, P.oak, 0.02),
      box([0.08, 0.4, 0.06], [0.26, 0.03, 0.2], ACCENT, 0, [0, 0.5, 0]),
      box([0.08, 0.43, 0.06], [0.22, 0.025, 0.17], P.white, 0, [0, 0.3, 0]),
      ...mug([-0.18, 0.4, -0.08]),
    ],
  },
  'drum-table': {
    name: 'Large round coffee table',
    footprint: { width: 1.1, depth: 1.1 },
    parts: [
      cylinder([0, 0.02, 0], 0.46, 0.3, P.oak, 0),
      ...repeat(24, (i) => {
        const angle = (i / 24) * Math.PI * 2;
        return [
          box(
            [Math.sin(angle) * 0.465, 0.03, Math.cos(angle) * 0.465],
            [0.05, 0.28, 0.02],
            P.oakDark,
            0,
            [0, angle, 0],
          ),
        ];
      }),
      cylinder([0, 0.32, 0], 0.54, 0.05, P.oak, 0.02),
      box([0.16, 0.37, 0.14], [0.3, 0.03, 0.22], P.navy, 0, [0, 0.3, 0]),
      box([0.16, 0.4, 0.14], [0.27, 0.02, 0.2], P.white, 0, [0, 0.1, 0]),
      ...deskPlant([-0.14, 0.37, -0.12], P.charcoal, 1.5),
    ],
  },
  'high-table': {
    name: 'High collaborative table with outlets',
    footprint: { width: 3.2, depth: 1.05 },
    parts: [
      ...woodTop([0, 0.94, 0], [3.2, 0.07, 1.05]),
      ...[-1.5, 1.5].flatMap((x) => [
        ...[-0.44, 0.44].map((z) =>
          box([x, 0, z], [0.06, 0.95, 0.06], P.ink, 0),
        ),
        box([x, 0.16, 0], [0.05, 0.05, 0.9], P.ink, 0),
      ]),
      box([0, 0.16, 0], [3, 0.05, 0.05], P.ink, 0),
      box([0, 1.008, 0], [2.6, 0.006, 0.14], P.charcoal, 0),
      ...[-0.55, 0.35, 1.05].flatMap((x) =>
        [-0.06, 0.06].map((dx) =>
          box([x + dx, 1.013, 0], [0.08, 0.006, 0.07], P.slate, 0),
        ),
      ),
      ...laptop([-0.95, 1.01, 0.24], '#a06be8'),
      ...mug([-0.6, 1.01, 0.3]),
      ...deskPlant([0.02, 1.01, 0.02], P.charcoal, 1.4),
      box([0.85, 1.01, -0.26], [0.22, 0.006, 0.3], P.cream, 0, [0, 0.4, 0]),
      box([1.1, 1.01, 0.28], [0.2, 0.03, 0.27], ACCENT, 0, [0, -0.2, 0]),
    ],
  },
  'phone-booth': {
    name: 'Acoustic phone booth',
    footprint: { width: 1.12, depth: 1.08 },
    seat: true,
    parts: phoneBooth,
  },
  'string-lights': {
    name: 'Decorative string lights',
    footprint: null,
    parts: [
      ...lightString([0.5, 2.25, -0.3], [2.05, 1.95, -3.12], 11),
      ...lightString([3.8, 1.95, -3.12], [4.5, 1.95, -3.12], 4),
      ...lightString([-0.6, 2.2, -0.2], [-6.45, 1.95, -2.9], 16),
    ],
  },

  // Creative rooms
  'prototype-printer': {
    name: 'Model making machine (prop)',
    footprint: { width: 0.6, depth: 0.45 },
    parts: [
      box([0, 0, 0], [0.56, 0.07, 0.42], P.charcoal, 0),
      ...[-0.26, 0.26].flatMap((x) =>
        [-0.19, 0.19].map((z) =>
          box([x, 0.07, z], [0.035, 0.5, 0.035], P.charcoal, 0),
        ),
      ),
      box([0, 0.55, 0], [0.56, 0.05, 0.42], P.charcoal, 0),
      box([0, 0.38, 0.02], [0.5, 0.035, 0.05], P.steel, 0),
      box([0.06, 0.32, 0.02], [0.08, 0.1, 0.08], ACCENT, 0),
      box([0, 0.075, 0], [0.4, 0.012, 0.3], P.steel, 0),
      cylinder([0.03, 0.087, 0], 0.08, 0.12, ACCENT, 0),
      cylinder([0.03, 0.2, 0], 0.05, 0.05, P.white, 0),
    ],
  },
  'planter-low': {
    name: 'Low leafy planter',
    footprint: { width: 0.55, depth: 0.55 },
    overhang: 0.35,
    parts: [
      box([0, 0, 0], [0.5, 0.36, 0.5], ACCENT, 0.02),
      box([0, 0.345, 0], [0.44, 0.02, 0.44], P.walnutDark, 0),
      ...foliage(18, [0, 0.36, 0], 0.55, 0.17, 1.15),
    ],
  },
  'rug-large': {
    name: 'Large rug',
    footprint: null,
    parts: [
      box([0, 0.02, 0], [4.4, 0.016, 3.4], ACCENT, 0),
      box([0, 0.02, 0], [4.24, 0.02, 3.24], P.cream, 0),
      box([0, 0.02, 0], [4.18, 0.023, 3.18], ACCENT, 0),
    ],
  },
  'rug-round': {
    name: 'Round woven rug',
    footprint: null,
    parts: [
      cylinder([0, 0.02, 0], 1.05, 0.016, ACCENT, 0),
      cylinder([0, 0.02, 0], 0.98, 0.02, P.linen, 0),
      cylinder([0, 0.02, 0], 0.7, 0.022, ACCENT, 0),
      cylinder([0, 0.02, 0], 0.66, 0.024, P.linen, 0),
    ],
  },
  'bar-stool': {
    name: 'High stool',
    footprint: { width: 0.44, depth: 0.44 },
    seat: true,
    parts: [
      ...stoolLegs(0.68),
      box([0, 0.67, 0], [0.42, 0.06, 0.4], ACCENT, 0.025),
      box([0, 0.72, -0.18], [0.4, 0.24, 0.05], ACCENT, 0.022, [-0.12, 0, 0]),
    ],
  },
  'idea-board': {
    name: 'Idea board with blank cards',
    footprint: { width: 1.9, depth: 0.4 },
    parts: [
      ...standFeet(1.7, 1.7),
      box([0, 0.55, 0], [1.9, 1.15, 0.06], P.oak, 0),
      box([0, 0.6, 0.02], [1.8, 1.05, 0.04], P.white, 0),
      ...repeat(12, (i) => [
        box(
          [-0.66 + (i % 4) * 0.44, 1.3 - Math.floor(i / 4) * 0.32, 0.045],
          [0.26 + (i % 3) * 0.04, 0.22, 0.012],
          [ACCENT, P.yellow, P.linen, P.teal, P.pink][(i * 2) % 5]!,
          0,
          [0, 0, ((i % 3) - 1) * 0.05],
        ),
      ]),
    ],
  },
} as const satisfies Record<string, Asset>;
