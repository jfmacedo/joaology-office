// Building blocks for furniture. Sizes are in metres and Y is the height of
// the underside, so parts can be stacked easily. Kept free of Three.js.

export type Triple = readonly [x: number, y: number, z: number];

/** Parts coloured "accent" take the colour chosen for each placement. */
export const ACCENT = 'accent';

export interface Part {
  shape: 'box' | 'cylinder' | 'sphere' | 'leaf' | 'halo';
  /** Middle of the part's underside, or the base of a leaf. */
  at: Triple;
  size: Triple;
  color: string;
  /** Radius of the softened edges, or the reach of a halo. */
  round: number;
  /** Rotation around the middle of the part, in radians. */
  tilt?: Triple;
  /**
   * Drawn see-through, at full brightness like a light, or as a soft pool of
   * light. None of these needs a real light source.
   */
  finish?: 'glass' | 'glow' | 'halo';
}

export const PALETTE = {
  oak: '#d8a670',
  oakDark: '#c18d58',
  walnut: '#875638',
  walnutDark: '#633c26',
  ink: '#2e3137',
  graphite: '#4a4e57',
  steel: '#a9b0b8',
  screen: '#1d2733',
  white: '#fbf9f5',
  cream: '#efe5d5',
  sand: '#d8c8b0',
  terracotta: '#c0693f',
  leaf: '#4f9a53',
  leafDark: '#357a44',
  leafLight: '#7dbb5d',
  red: '#d0473f',
  blue: '#3b78d8',
  yellow: '#efb634',
  teal: '#2a9d98',
  pink: '#e2a3ae',
  navy: '#1c2740',
  mustard: '#dcae3c',
  moss: '#9dbb2f',
  mossDark: '#7fa02a',
  mossLight: '#b6cd45',
  light: '#ffdf9e',
  stone: '#e9e4da',
  brass: '#c79a45',
  charcoal: '#2b2e35',
  slate: '#5d626c',
  marble: '#f4f1ec',
  leather: '#7c4a2d',
  leatherDark: '#653a23',
  burgundy: '#7a3b55',
  forest: '#24513b',
  emerald: '#2f7d57',
  purple: '#6b46a8',
  linen: '#e6dccb',
  warmGlow: '#ffc56b',
  blueGlow: '#3f9dff',
  cyanGlow: '#58dcf0',
  purpleGlow: '#a273ff',
} as const;

const P = PALETTE;

export function box(
  [x, y, z]: Triple,
  size: Triple,
  color: string,
  round = 0.02,
  tilt?: Triple,
): Part {
  return {
    shape: 'box',
    at: [x, y, z],
    size,
    color,
    round,
    ...(tilt && { tilt }),
  };
}

export function cylinder(
  at: Triple,
  radius: number,
  height: number,
  color: string,
  round = 0.015,
  tilt?: Triple,
): Part {
  return {
    shape: 'cylinder',
    at,
    size: [radius * 2, height, radius * 2],
    color,
    round,
    ...(tilt && { tilt }),
  };
}

export function sphere(
  at: Triple,
  size: Triple,
  color: string,
  tilt?: Triple,
): Part {
  return {
    shape: 'sphere',
    at,
    size,
    color,
    round: 0,
    ...(tilt && { tilt }),
  };
}

export const glass = (part: Part): Part => ({ ...part, finish: 'glass' });
export const glow = (part: Part): Part => ({ ...part, finish: 'glow' });

/** Moves a group of parts, for example to put a lamp on a desk. */
export function move(parts: readonly Part[], [dx, dy, dz]: Triple): Part[] {
  return parts.map((part) => ({
    ...part,
    at: [part.at[0] + dx, part.at[1] + dy, part.at[2] + dz],
  }));
}

export function repeat<T>(count: number, make: (index: number) => T[]): T[] {
  return Array.from({ length: count }, (_, index) => make(index)).flat();
}

/** A wooden top with a few fine grain lines. */
export function woodTop(
  [x, y, z]: Triple,
  [width, height, depth]: Triple,
  wood: 'oak' | 'walnut' = 'oak',
): Part[] {
  const grain = wood === 'oak' ? P.oakDark : P.walnutDark;
  return [
    box([x, y, z], [width, height, depth], P[wood], 0.03),
    ...[-0.28, 0.02, 0.3].map((share, index) =>
      box(
        [x + (index - 1) * width * 0.08, y + height, z + depth * share],
        [width * 0.72, 0.003, 0.012],
        grain,
        0,
      ),
    ),
  ];
}

export function fourLegs(
  width: number,
  depth: number,
  height: number,
  color: string,
  radius = 0.03,
): Part[] {
  return [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) =>
      cylinder(
        [(sx * width) / 2, 0, (sz * depth) / 2],
        radius,
        height,
        color,
        0.005,
      ),
    ),
  );
}

/** A slim monitor facing +Z that shows only an abstract picture. */
export function monitor(
  [x, y, z]: Triple,
  width = 0.62,
  turn = 0,
  tint = '#6f8fd8',
): Part[] {
  const height = width * 0.58;
  /** Something flat on the screen, measured from its middle. */
  const onScreen = (
    across: number,
    up: number,
    size: readonly [number, number],
    color: string,
    layer: number,
  ) =>
    glow(
      box(
        [
          x + Math.cos(turn) * across + Math.sin(turn) * (0.018 + layer),
          y + 0.13 + height / 2 + up - size[1] / 2,
          z - Math.sin(turn) * across + Math.cos(turn) * (0.018 + layer),
        ],
        [size[0], size[1], 0.004],
        color,
        0,
        [0, turn, 0],
      ),
    );
  return [
    box([x, y, z - 0.02], [0.24, 0.015, 0.17], P.charcoal, 0),
    box([x, y, z - 0.04], [0.05, 0.2, 0.03], P.charcoal, 0),
    box([x, y + 0.13, z], [width, height, 0.03], P.charcoal, 0, [0, turn, 0]),
    onScreen(0, 0, [width - 0.03, height - 0.03], '#1f2a47', 0),
    onScreen(-width * 0.16, 0, [width * 0.5, height * 0.62], tint, 0.002),
    ...[0.1, 0, -0.1].map((up) =>
      onScreen(width * 0.29, up, [width * 0.24, 0.025], '#c9d6f2', 0.002),
    ),
  ];
}

export function laptop([x, y, z]: Triple, tint = '#8f7be0'): Part[] {
  return [
    box([x, y, z], [0.34, 0.016, 0.24], P.steel, 0),
    box([x, y + 0.016, z + 0.02], [0.29, 0.002, 0.12], P.graphite, 0),
    box(
      [x, y + 0.01, z - 0.14],
      [0.34, 0.22, 0.012],
      P.steel,
      0,
      [-0.25, 0, 0],
    ),
    glow(
      box(
        [x, y + 0.02, z - 0.131],
        [0.31, 0.19, 0.006],
        tint,
        0,
        [-0.25, 0, 0],
      ),
    ),
  ];
}

export function mug([x, y, z]: Triple, color: string = P.white): Part[] {
  return [cylinder([x, y, z], 0.04, 0.09, color, 0.01)];
}

/** A round terracotta or white pot with soil. */
export function pot(radius: number, height: number, color: string): Part[] {
  return [
    cylinder([0, 0, 0], radius, height, color, 0.04),
    cylinder([0, height - 0.02, 0], radius * 0.82, 0.03, P.walnutDark, 0.005),
  ];
}

/** One bent leaf growing from its base. Pitch 0 is upright, PI hangs down. */
export const leaf = (
  at: Triple,
  length: number,
  width: number,
  bend: number,
  pitch: number,
  yaw: number,
  color: string,
): Part => ({
  shape: 'leaf',
  at,
  size: [width, length, bend],
  color,
  round: 0,
  tilt: [pitch, yaw, 0],
});

const FOLIAGE = ['#3f8a46', '#2f7340', '#5ca24d', '#4a9649', '#78b356'];

/** A full plant: upright leaves in the middle and arching ones around it. */
export function foliage(
  count: number,
  [x, y, z]: Triple,
  length: number,
  width: number,
  spread = 1.05,
): Part[] {
  return Array.from({ length: count }, (_, i) => {
    const share = count > 1 ? i / (count - 1) : 0;
    const yaw = i * 2.4;
    return leaf(
      [x + Math.sin(yaw) * 0.03, y, z + Math.cos(yaw) * 0.03],
      length * (1 - 0.35 * share) * (0.9 + ((i * 7) % 5) * 0.05),
      width,
      0.5 + share * 0.5,
      0.08 + spread * share,
      yaw,
      FOLIAGE[(i * 3) % FOLIAGE.length]!,
    );
  });
}

/** Small leaves hanging over the +Z edge of a shelf or planter. */
export function trailing([x, y, z]: Triple, length: number, seed = 0): Part[] {
  return Array.from({ length: Math.ceil(length / 0.055) }, (_, i) =>
    leaf(
      [x + Math.sin(i * 1.7 + seed) * 0.05, y - i * 0.055, z],
      0.13,
      0.08,
      0.5,
      1.5 + ((i * 5) % 4) * 0.2,
      Math.sin(i * 2.3 + seed) * 1.2,
      FOLIAGE[(i + seed) % FOLIAGE.length]!,
    ),
  );
}

/** A small potted plant for tables and shelves. */
export function deskPlant(
  [x, y, z]: Triple,
  color: string = P.white,
  size = 1,
): Part[] {
  return [
    cylinder([x, y, z], 0.065 * size, 0.11 * size, color, 0),
    ...foliage(11, [x, y + 0.09 * size, z], 0.24 * size, 0.09 * size, 1.15),
  ];
}

/** A soft pool of light on the floor, or on a wall when upright. */
export function halo(
  at: Triple,
  [width, height]: readonly [number, number],
  reach: number,
  color: string,
  upright = false,
): Part {
  return {
    shape: 'halo',
    at,
    size: [width, 0, height],
    color,
    round: reach,
    finish: 'halo',
    ...(upright && { tilt: [Math.PI / 2, 0, 0] as const }),
  };
}

/** A row of books in different sizes and colours, standing on a shelf. */
export function books(
  [left, y, z]: Triple,
  width: number,
  seed: number,
): Part[] {
  const colors = [
    P.red,
    P.blue,
    P.cream,
    P.yellow,
    P.teal,
    P.navy,
    ACCENT,
    P.terracotta,
  ];
  const parts: Part[] = [];
  let x = left;
  for (let i = seed; ; i++) {
    const thickness = 0.05 + ((i * 5) % 4) * 0.014;
    if (x + thickness > left + width) return parts;
    // Leaves an occasional gap so the shelf looks used.
    if ((i * 3 + seed) % 11 !== 0) {
      parts.push(
        box(
          [x + thickness / 2, y, z],
          [thickness - 0.006, 0.24 + ((i * 7) % 5) * 0.018, 0.22],
          colors[(i * 5 + seed) % colors.length]!,
          0,
        ),
      );
    }
    x += thickness;
  }
}

/** Pens in a small cup. */
export function penCup([x, y, z]: Triple): Part[] {
  return [
    cylinder([x, y, z], 0.04, 0.1, P.ink, 0.008),
    ...[P.red, P.yellow, P.blue].map((color, i) =>
      cylinder([x + (i - 1) * 0.016, y + 0.06, z], 0.006, 0.12, color, 0.002, [
        0,
        0,
        (1 - i) * 0.14,
      ]),
    ),
  ];
}

/** A keyboard and mouse on a table, used from +Z. */
export function keyboard([x, y, z]: Triple): Part[] {
  return [
    box([x, y, z], [0.42, 0.018, 0.14], P.white, 0),
    box([x + 0.3, y, z], [0.06, 0.025, 0.1], P.white, 0),
  ];
}

/** Turns a group of parts by half a turn around the vertical axis. */
export function halfTurn(parts: readonly Part[]): Part[] {
  return parts.map((part) => ({
    ...part,
    at: [-part.at[0], part.at[1], -part.at[2]],
    tilt: [-(part.tilt?.[0] ?? 0), part.tilt?.[1] ?? 0, -(part.tilt?.[2] ?? 0)],
  }));
}
