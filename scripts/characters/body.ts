// Bodies and clothes, shared by all characters.

import {
  blend,
  crop,
  curve,
  ellipsoid,
  polygon,
  stick,
  together,
  upright,
  type Point2,
  type Section,
  type Shape,
  type Vec,
} from './shapes.ts';
import type { Colour, Sculpture } from './sculpture.ts';
import type { Bounds } from './mesh.ts';
import {
  ARM_DIRECTION,
  LOWER_ARM,
  UPPER_ARM,
  createFrame,
  onArm,
  onFoot,
  onLeg,
  onNeck,
  onTorso,
  type Frame,
} from './skeleton.ts';

export interface Build {
  shoulder: readonly [x: number, y: number];
  hipX: number;
  sections: readonly Section[];
  neck: number;
  /** Thickness of arms and legs, 1 is average. */
  arms: number;
  legs: number;
}

const WAIST = 0.97;
const TORSO_BOUNDS: Bounds = [
  [-0.56, 0.68, -0.22],
  [0.56, 1.5, 0.24],
];

export type ShoeKind = 'dress' | 'boot' | 'sneaker' | 'flat' | 'loafer';

export interface TopOptions {
  colour: Colour;
  /** Space between the body and the cloth. */
  offset: number;
  hem: number;
  /** Extra width at the hem. */
  flare?: number;
  /** Share of the forearm covered by the sleeve. Negative: no sleeves. */
  sleeve: number;
  sleeveWidth: number;
  /** Rolled or ribbed edge at the end of the sleeve. */
  cuff?: number;
  /** Half width of the front opening, by height. */
  opening?: readonly Point2[];
  /** Depth of the neckline, below the neck, by distance from the middle. */
  neckline?: number;
  triangles: number;
}

export class Body {
  private readonly sculpture: Sculpture;
  private readonly build: Build;
  readonly frame: Frame;
  readonly torso: Shape;

  constructor(sculpture: Sculpture, build: Build) {
    this.sculpture = sculpture;
    this.build = build;
    this.frame = createFrame(...build.shoulder, build.hipX);
    this.torso = upright(build.sections);
  }

  private alongArm(distance: number, forward = 0): Vec {
    const [x, y, z] = this.frame.shoulder;
    return [
      x + ARM_DIRECTION[0] * distance,
      y + ARM_DIRECTION[1] * distance,
      z + forward,
    ];
  }

  addNeck(skin: Colour) {
    const { neck } = this.build;
    const base = this.frame.neck;
    // Includes the upper chest, seen in open necklines.
    const chest: Shape = (x, y, z) =>
      crop(this.torso(x, y, z), Math.abs(y - (base - 0.09)) - 0.11, 0.02);
    this.sculpture.add({
      shape: together(
        0.03,
        stick([0, base - 0.06, -0.012], [0, 1.52, 0.002], neck * 1.06, neck),
        chest,
      ),
      bounds: [
        [-0.2, base - 0.24, -0.16],
        [0.2, 1.6, 0.16],
      ],
      cell: 0.007,
      triangles: 420,
      colour: skin,
      bind: onNeck(this.frame),
    });
  }

  /** Bare forearms, from under the sleeve, and hands. */
  addArms(skin: Colour, bare: boolean) {
    const size = this.build.arms;
    const [dx, dy] = ARM_DIRECTION;
    // The palm faces the body and the thumb points forwards.
    const at = (down: number, across: number, inwards = 0): Vec => {
      const [x, y, z] = this.alongArm(UPPER_ARM + LOWER_ARM + down, across);
      return [x + dy * inwards, y - dx * inwards, z];
    };
    const fingers = [-0.027, -0.0095, 0.0085, 0.026].map((across, i) => {
      const length = [0.056, 0.068, 0.072, 0.064][i]!;
      return together(
        0.004,
        stick(
          at(0.075, across * 0.92),
          at(0.075 + length * 0.55, across, 0.006),
          0.0118,
          0.0108,
        ),
        stick(
          at(0.075 + length * 0.55, across, 0.006),
          at(0.075 + length, across * 0.95, 0.02),
          0.0108,
          0.009,
        ),
      );
    });
    const palm = together(
      0.02,
      stick(at(0.024, -0.013), at(0.074, -0.017), 0.0185, 0.0165),
      stick(at(0.024, 0.013), at(0.074, 0.016), 0.0185, 0.0165),
    );
    const thumb = together(
      0.008,
      stick(at(0.02, 0.022, 0.004), at(0.052, 0.045, 0.01), 0.0155, 0.0125),
      stick(at(0.052, 0.045, 0.01), at(0.085, 0.05, 0.014), 0.0125, 0.0095),
    );
    const wrist = stick(at(-0.03, 0), at(0.02, 0), 0.0245 * size, 0.022);
    const hand: Shape = (x, y, z) => {
      let d = blend(palm(x, y, z), wrist(x, y, z), 0.02);
      for (const finger of fingers) d = blend(d, finger(x, y, z), 0.006);
      return blend(d, thumb(x, y, z), 0.012);
    };
    const [wx, wy] = this.frame.wrist;
    this.sculpture.add({
      shape: hand,
      bounds: [
        [wx - 0.06, wy - 0.17, -0.07],
        [wx + 0.15, wy + 0.05, 0.085],
      ],
      cell: 0.0042,
      triangles: 760,
      colour: skin,
      bind: onArm(this.frame),
      mirrored: true,
    });
    if (!bare) return;
    const from = this.alongArm(UPPER_ARM - 0.03);
    this.sculpture.add({
      shape: together(
        0.02,
        stick(
          from,
          this.alongArm(UPPER_ARM + 0.09),
          0.036 * size,
          0.0375 * size,
        ),
        stick(
          this.alongArm(UPPER_ARM + 0.09),
          this.alongArm(UPPER_ARM + LOWER_ARM + 0.005),
          0.0375 * size,
          0.0245 * size,
        ),
      ),
      bounds: [
        [wx - 0.2, wy - 0.05, -0.07],
        [wx + 0.06, from[1] + 0.06, 0.06],
      ],
      cell: 0.006,
      triangles: 260,
      colour: skin,
      bind: onArm(this.frame),
      mirrored: true,
    });
  }

  addTrousers(
    colour: Colour,
    hem: number,
    width: readonly [number, number, number],
    turnUp?: Colour,
  ) {
    const { hip, knee, ankle } = this.frame;
    const size = this.build.legs;
    const [thigh, middle, end] = width.map((value) => value * size) as [
      number,
      number,
      number,
    ];
    const low: Vec = [ankle[0], hem - 0.03, ankle[2] + 0.006];
    const leg = together(
      0.03,
      stick([hip[0], hip[1] - 0.02, 0], knee, thigh, middle),
      stick(knee, low, middle, end),
    );
    const pelvis: Shape = (x, y, z) =>
      crop(this.torso(x, y, z) - 0.003, y - (WAIST + 0.012), 0.012);
    const shape: Shape = (x, y, z) => {
      const side = Math.abs(x);
      const top = crop(pelvis(x, y, z), 0.79 - y, 0.09);
      const d = blend(top, leg(side, y, z), 0.05);
      // A crease where the cloth rests on the shoe.
      const fold =
        0.0025 * Math.sin((y - hem) * 95) * Math.max(0, 1 - (y - hem) * 7);
      return crop(d - fold, hem - y, 0.008);
    };
    this.sculpture.add({
      shape,
      bounds: [
        [-0.24, hem - 0.03, -0.17],
        [0.24, 1.0, 0.18],
      ],
      cell: 0.009,
      triangles: 1150,
      colour,
      bind: onLeg(this.frame),
    });
    if (!turnUp) return;
    this.sculpture.add({
      shape: (x, y, z) =>
        crop(leg(x, y, z) - 0.007, Math.abs(y - hem - 0.018) - 0.022, 0.006),
      bounds: [
        [0.0, hem - 0.03, -0.12],
        [0.22, hem + 0.06, 0.12],
      ],
      cell: 0.006,
      triangles: 240,
      colour: turnUp,
      bind: onLeg(this.frame),
      mirrored: true,
    });
  }

  addShoes(
    kind: ShoeKind,
    colour: Colour,
    soleColour: Colour,
    skin: Colour,
    laces?: Colour,
  ) {
    const { ankle } = this.frame;
    const slim = kind === 'flat' || kind === 'loafer' ? 0.86 : 1;
    const turn = 0.16;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const local =
      (shape: Shape): Shape =>
      (x, y, z) => {
        const px = x - ankle[0];
        const pz = z - ankle[2];
        return shape(px * cos - pz * sin, y, px * sin + pz * cos);
      };
    const thick = {
      dress: 0.016,
      boot: 0.026,
      sneaker: 0.028,
      flat: 0.009,
      loafer: 0.015,
    }[kind];
    const outline = (x: number, z: number) => {
      const heel = Math.hypot(x / 0.036, (z + 0.022) / 0.045) - 1;
      const toe = Math.hypot((x + 0.004) / 0.046, (z - 0.095) / 0.085) - 1;
      return blend(heel * 0.038, toe * 0.05, 0.05) * slim;
    };
    const upper = together(
      0.035,
      ellipsoid([0, 0.045, -0.02], [0.037 * slim, 0.048, 0.048]),
      ellipsoid([-0.003, 0.034, 0.08], [0.0445 * slim, 0.037, 0.094]),
      ellipsoid([0, 0.07, 0.022], [0.033 * slim, 0.036, 0.055]),
    );
    const tall = kind === 'boot' || kind === 'sneaker' || kind === 'dress';
    const shaft = stick([0, 0.05, -0.008], [0, 0.115, -0.006], 0.041, 0.041);
    const mouth = ellipsoid([0, 0.105, 0.012], [0.03, 0.062, 0.062]);
    const bounds: Bounds = [
      [ankle[0] - 0.09, -0.012, ankle[2] - 0.1],
      [ankle[0] + 0.1, 0.175, ankle[2] + 0.21],
    ];
    const add = (
      shape: Shape,
      triangles: number,
      tint: Colour,
      cell = 0.0055,
    ) => {
      this.sculpture.add({
        shape: local(shape),
        bounds,
        cell,
        triangles,
        colour: tint,
        bind: onFoot,
        mirrored: true,
      });
    };
    add(
      (x, y, z) => {
        let d = upper(x, y, z);
        if (tall) d = blend(d, shaft(x, y, z), 0.03);
        else d = crop(d, -mouth(x, y, z), 0.006);
        return crop(d, thick * 0.6 - y, 0.004);
      },
      640,
      colour,
    );
    add(
      (x, y, z) =>
        crop(
          outline(x, z) - 0.0035,
          Math.abs(y - thick / 2) - thick / 2,
          0.005,
        ),
      260,
      soleColour,
      0.005,
    );
    if (!tall) {
      add(
        together(
          0.03,
          stick([0, 0.14, -0.006], [0, 0.07, -0.012], 0.03, 0.03),
          ellipsoid([-0.002, 0.036, 0.06], [0.031, 0.031, 0.075]),
        ),
        300,
        skin,
      );
    }
    if (laces) {
      const rows = [0.036, 0.056, 0.076].map((z, i) =>
        stick(
          [-0.019, 0.1 - i * 0.0115, z],
          [0.017, 0.1 - i * 0.0115, z + 0.004],
          0.0042,
          0.0042,
        ),
      );
      add(together(0.001, ...rows), 170, laces, 0.0035);
    }
    if (kind === 'loafer') {
      add(
        (x, y, z) =>
          crop(upper(x, y, z) - 0.004, Math.abs(z - 0.062) - 0.012, 0.004),
        120,
        soleColour,
      );
    }
  }

  addBelt(colour: Colour, buckle: Colour) {
    const surface: Shape = (x, y, z) => this.torso(x, y, z) - 0.009;
    this.sculpture.add({
      shape: (x, y, z) =>
        crop(surface(x, y, z), Math.abs(y - WAIST) - 0.017, 0.005),
      bounds: [
        [-0.2, 0.93, -0.17],
        [0.2, 1.01, 0.18],
      ],
      cell: 0.006,
      triangles: 300,
      colour,
      bind: () => ({ hips: 1 }),
    });
    this.addDecal(
      surface,
      0.006,
      [
        [-0.024, WAIST - 0.019],
        [0.024, WAIST - 0.019],
        [0.024, WAIST + 0.019],
        [-0.024, WAIST + 0.019],
      ],
      buckle,
      60,
      { single: true },
    );
    this.addDecal(
      surface,
      0.0085,
      [
        [-0.014, WAIST - 0.009],
        [0.014, WAIST - 0.009],
        [0.014, WAIST + 0.009],
        [-0.014, WAIST + 0.009],
      ],
      colour,
      40,
      { single: true },
    );
  }

  /** The cloth of a garment before the front is opened. */
  private cloth(options: TopOptions): Shape {
    const { offset, hem, flare = 0, sleeve, sleeveWidth } = options;
    const wrist = UPPER_ARM + LOWER_ARM * sleeve;
    const elbow = this.alongArm(UPPER_ARM);
    const upper = 0.054 * sleeveWidth;
    const arm = together(
      0.02,
      stick(this.alongArm(-0.004), elbow, upper, upper * 0.86),
      stick(elbow, this.alongArm(wrist), upper * 0.86, upper * 0.76),
    );
    const [ex, ey] = this.alongArm(wrist);
    const top = this.frame.neck + 0.012;
    return (x, y, z) => {
      const side = Math.abs(x);
      const spread = flare * Math.max(0, (1.0 - y) / (1.0 - hem));
      let d = this.torso(x, y, z) - offset - Math.max(spread, 0);
      d = crop(d, Math.max(hem - y, y - top), 0.012);
      if (sleeve < 0) return d;
      // Soft folds inside the elbow and above the cuff.
      const t =
        (side - this.frame.elbow[0]) * ARM_DIRECTION[0] +
        (y - this.frame.elbow[1]) * ARM_DIRECTION[1];
      const fold =
        0.0028 * Math.sin(t * 120 + z * 30) * Math.exp(-((t / 0.07) ** 2));
      const end = (side - ex) * ARM_DIRECTION[0] + (y - ey) * ARM_DIRECTION[1];
      const sleeveShape = crop(arm(side, y, z) - fold, end, 0.006);
      return blend(d, sleeveShape, 0.06);
    };
  }

  /** Adds a shirt or jacket and returns its uncut surface for details. */
  addTop(options: TopOptions): Shape {
    const { colour, triangles, opening, neckline, sleeve, cuff } = options;
    const cloth = this.cloth(options);
    const width = opening && curve(opening);
    const shape: Shape = (x, y, z) => {
      let d = cloth(x, y, z);
      if (width) d = crop(d, Math.min(width(y) - Math.abs(x), z), 0.007);
      if (neckline) {
        const hole =
          Math.hypot(x, (y - this.frame.neck - 0.03) * (0.075 / neckline)) -
          0.075;
        d = crop(d, Math.min(-hole, z + 0.02), 0.006);
      }
      return d;
    };
    const bind = onTorso(this.frame, this.torso);
    this.sculpture.add({
      shape,
      bounds:
        sleeve < 0
          ? [
              [-0.25, 0.68, -0.2],
              [0.25, 1.5, 0.22],
            ]
          : TORSO_BOUNDS,
      cell: 0.0085,
      triangles,
      colour,
      bind,
    });
    if (cuff && sleeve > 0) {
      const end = UPPER_ARM + LOWER_ARM * sleeve;
      const radius = 0.054 * options.sleeveWidth * 0.76 + cuff;
      const [x, y] = this.alongArm(end - 0.022);
      const tube = stick(
        this.alongArm(end - 0.1),
        this.alongArm(end + 0.06),
        radius,
        radius,
      );
      this.sculpture.add({
        shape: (px, py, pz) => {
          const t = (px - x) * ARM_DIRECTION[0] + (py - y) * ARM_DIRECTION[1];
          return crop(tube(px, py, pz), Math.abs(t) - 0.024, 0.008);
        },
        bounds: [
          [x - 0.09, y - 0.09, -0.08],
          [x + 0.09, y + 0.09, 0.07],
        ],
        cell: 0.006,
        triangles: 260,
        colour,
        bind,
        mirrored: true,
      });
    }
    return cloth;
  }

  /** A flat detail lying on cloth, drawn as seen from the front. */
  addDecal(
    surface: Shape,
    thickness: number,
    outline: readonly Point2[],
    colour: Colour,
    triangles: number,
    options: { single?: boolean; round?: number } = {},
  ) {
    const area = polygon(outline);
    const xs = outline.map(([x]) => x);
    const ys = outline.map(([, y]) => y);
    const edge = Math.min(thickness, options.round ?? 0.004);
    this.sculpture.add({
      shape: (x, y, z) => {
        const d = surface(x, y, z);
        const shell = Math.max(d - thickness, -d - 0.006);
        return crop(shell, Math.max(area(x, y), 0.01 - z), edge);
      },
      bounds: [
        [Math.min(...xs) - 0.012, Math.min(...ys) - 0.012, 0],
        [Math.max(...xs) + 0.012, Math.max(...ys) + 0.012, 0.24],
      ],
      cell: 0.0042,
      triangles,
      colour,
      bind: onTorso(this.frame, this.torso),
      mirrored: !options.single,
    });
  }

  /** A band standing around the neck, open at the front. */
  addCollar(
    colour: Colour,
    options: {
      radius: number;
      height: number;
      thickness: number;
      gap: number;
      tilt?: number;
      triangles?: number;
      base?: number;
    },
  ) {
    const { radius, height, thickness, gap, tilt = 0.35 } = options;
    const base = options.base ?? this.frame.neck - 0.012;
    this.sculpture.add({
      shape: (x, y, z) => {
        const level = y - base + z * tilt;
        const flare = radius - level * 0.12;
        const ring =
          Math.abs(Math.hypot(x, (z + 0.008) * 1.08) - flare) - thickness;
        const open = z > 0 ? gap - Math.abs(x) : -0.05;
        return crop(
          ring,
          Math.max(Math.abs(level) - height, open),
          thickness * 0.9,
        );
      },
      bounds: [
        [-0.17, base - 0.13, -0.19],
        [0.17, base + 0.14, 0.17],
      ],
      cell: 0.0048,
      triangles: options.triangles ?? 420,
      colour,
      bind: () => ({ chest: 1 }),
    });
  }

  addButtons(
    surface: Shape,
    points: readonly Point2[],
    colour: Colour,
    radius = 0.0075,
  ) {
    for (const [x, y] of points) {
      let low = 0;
      let high = 0.25;
      for (let i = 0; i < 20; i++) {
        const z = (low + high) / 2;
        if (surface(x, y, z) < 0) low = z;
        else high = z;
      }
      this.sculpture.add({
        shape: ellipsoid([x, y, low], [radius, radius, 0.004]),
        bounds: [
          [x - 0.014, y - 0.014, low - 0.009],
          [x + 0.014, y + 0.014, low + 0.009],
        ],
        cell: 0.0026,
        triangles: 40,
        colour,
        bind: onTorso(this.frame, this.torso),
        shaded: false,
      });
    }
  }
}
