import {
  ACCENT,
  PALETTE as P,
  box,
  cylinder,
  fourLegs,
  repeat,
  sphere,
  type Part,
} from './parts.ts';

/**
 * Original furniture, modelled in code for this project. The front of every
 * asset faces +Z: the open side of a seat, or the side a person uses.
 */
export interface Asset {
  name: string;
  /** What is drawn. */
  parts: readonly Part[];
  /**
   * The floor area people cannot walk through, set separately from the drawing.
   * Null for rugs and other things that do not block the way.
   */
  footprint: { width: number; depth: number } | null;
  /** How far leaves or a lamp arm may reach over the blocked area, in metres. */
  overhang?: number;
  /** Seats must stay reachable on foot. */
  seat?: true;
}

export const seatShell = (color: string): Part[] => [
  box([0, 0.42, 0.02], [0.52, 0.09, 0.5], color, 0.04),
  box([0, 0.52, -0.22], [0.48, 0.44, 0.08], color, 0.04, [-0.12, 0, 0]),
];

export const wheelBase: Part[] = [
  ...repeat(5, (i) => {
    const angle = (i * Math.PI * 2) / 5;
    return [
      box(
        [Math.sin(angle) * 0.14, 0.04, Math.cos(angle) * 0.14],
        [0.05, 0.035, 0.28],
        P.graphite,
        0.01,
        [0, angle, 0],
      ),
      sphere(
        [Math.sin(angle) * 0.25, 0, Math.cos(angle) * 0.25],
        [0.06, 0.06, 0.06],
        P.ink,
      ),
    ];
  }),
  cylinder([0, 0.06, 0], 0.035, 0.38, P.steel),
];

/** A cream sofa. Two cushions take the accent colour. */
export const sofaParts = (width: number, seats: number): Part[] => {
  const inner = width - 0.36;
  const seat = inner / seats;
  return [
    ...fourLegs(width - 0.24, 0.66, 0.13, P.walnut, 0.025),
    box([0, 0.12, 0], [width, 0.2, 0.9], P.linen, 0.05),
    box([0, 0.28, -0.36], [width, 0.5, 0.18], P.linen, 0.07),
    ...[-1, 1].map((side) =>
      box(
        [side * (width / 2 - 0.09), 0.28, 0.02],
        [0.18, 0.32, 0.86],
        P.linen,
        0.07,
      ),
    ),
    ...repeat(seats, (i) => {
      const x = -inner / 2 + seat * (i + 0.5);
      return [
        box([x, 0.31, 0.08], [seat - 0.02, 0.16, 0.68], P.cream, 0.05),
        box(
          [x, 0.45, -0.21],
          [seat - 0.03, 0.36, 0.15],
          P.cream,
          0.06,
          [-0.16, 0, 0],
        ),
      ];
    }),
    ...[-1, 1].map((side) =>
      box(
        [side * (inner / 2 - 0.2), 0.46, 0],
        [0.36, 0.34, 0.12],
        ACCENT,
        0.05,
        [-0.35, -side * 0.45, 0],
      ),
    ),
  ];
};

/** A round armchair with a curved back and one accent cushion. */
export const tubChair = (legs: string): Part[] => [
  ...fourLegs(0.48, 0.46, 0.18, legs, 0.02),
  cylinder([0, 0.16, 0.02], 0.38, 0.18, P.linen, 0.05),
  cylinder([0, 0.32, 0.05], 0.32, 0.12, P.cream, 0.05),
  ...repeat(9, (i) => {
    const angle = Math.PI + (i - 4) * 0.42;
    const height = 0.52 - Math.abs(i - 4) * 0.045;
    return [
      box(
        [Math.sin(angle) * 0.37, 0.2, Math.cos(angle) * 0.35],
        [0.2, height, 0.12],
        P.linen,
        0.05,
        [0, angle, 0],
      ),
    ];
  }),
  box([0, 0.44, -0.14], [0.34, 0.3, 0.11], ACCENT, 0.05, [-0.3, 0, 0]),
];

export const shelfFrame = (
  width: number,
  height: number,
  levels: number,
): Part[] => {
  const step = (height - 0.1) / levels;
  return [
    box([0, 0, -0.17], [width, height, 0.03], P.walnut, 0.01),
    ...[-1, 1].map((side) =>
      box(
        [side * (width / 2 - 0.025), 0, 0],
        [0.05, height, 0.38],
        P.oak,
        0.015,
      ),
    ),
    ...repeat(levels + 1, (i) => [
      box([0, 0.05 + i * step, 0], [width - 0.06, 0.04, 0.36], P.oak, 0.01),
    ]),
  ];
};

export const standFeet = (span: number, height: number): Part[] =>
  [-1, 1].flatMap((side) => [
    box([(side * span) / 2, 0, 0], [0.05, height, 0.05], P.graphite, 0.01),
    box([(side * span) / 2, 0, 0], [0.07, 0.04, 0.36], P.graphite, 0.015),
  ]);

/** Picks a colour without any visible pattern, always the same way. */
export const pick = (colors: readonly string[], seed: number) =>
  colors[(seed * 7 + ((seed * seed) % 5)) % colors.length]!;

export const stoolLegs = (height: number): Part[] => [
  ...fourLegs(0.32, 0.32, height, P.steel, 0.014),
  box([0, 0.24, 0.16], [0.32, 0.02, 0.02], P.steel, 0),
  box([0, 0.24, -0.16], [0.32, 0.02, 0.02], P.steel, 0),
];
