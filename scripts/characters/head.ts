// Faces, glasses, beards and hair. Everything is sculpted around the middle
// of the skull and then moved onto the neck.

import {
  ball,
  blend,
  clamp,
  crop,
  curve,
  ellipsoid,
  mix,
  smoothstep,
  stick,
  strand,
  together,
  type Point2,
  type Shape,
  type Vec,
} from './shapes.ts';
import {
  linear,
  mixColour,
  unit,
  type Colour,
  type Rgb,
  type Sculpture,
} from './sculpture.ts';
import { onHead } from './skeleton.ts';

export interface Face {
  skin: string;
  blush: string;
  /** Width of the jaw and fullness of the cheeks, 1 is average. */
  jaw: number;
  cheeks: number;
  nose: number;
  eyes: string;
  /** Size of the eyes, 1 is average. */
  eyeSize: number;
  /** Dark lines along the upper lids. */
  lashes?: boolean;
  brows: { colour: string; thickness: number; lift: number };
  lips: { colour: string; thickness: number };
  freckles?: string;
}

const CENTRE: Vec = [0, 1.592, 0.012];
const SCALE = 1.12;
const HAIR_CELL = 0.0045;

const place = ([x, y, z]: Vec): Vec => [
  CENTRE[0] + x * SCALE,
  CENTRE[1] + y * SCALE,
  CENTRE[2] + z * SCALE,
];
const placed =
  (shape: Shape): Shape =>
  (x, y, z) =>
    shape(
      (x - CENTRE[0]) / SCALE,
      (y - CENTRE[1]) / SCALE,
      (z - CENTRE[2]) / SCALE,
    ) * SCALE;
const unplaced = ([x, y, z]: Vec): Vec => [
  (x - CENTRE[0]) / SCALE,
  (y - CENTRE[1]) / SCALE,
  (z - CENTRE[2]) / SCALE,
];

const both = (shape: (side: 1 | -1) => Shape) => [shape(1), shape(-1)];
const SKULL = ellipsoid([0, 0.034, -0.012], [0.098, 0.106, 0.112]);
const EYE: Vec = [0.0375, 0.008, 0.079];
/** Height of the upper lids above the middle of the eyes. */
const LID = 0.0205;

export class Head {
  private readonly sculpture: Sculpture;
  private readonly face: Face;
  /** The bare skin, used to lay hair and beards on. */
  readonly surface: Shape;

  constructor(sculpture: Sculpture, face: Face) {
    this.sculpture = sculpture;
    this.face = face;
    const { jaw, cheeks, nose } = face;
    const smooth = together(
      0.045,
      SKULL,
      ellipsoid([0, -0.044, 0.018], [0.083 * jaw, 0.084, 0.083]),
      ellipsoid([0, -0.1, 0.044], [0.042 * jaw, 0.03, 0.036]),
      ...both((s) => ball([0.049 * s, -0.042, 0.058], 0.037 * cheeks)),
    );
    const sockets = both((s) =>
      ellipsoid([0.038 * s, 0.012, 0.118], [0.03, 0.026, 0.024]),
    );
    const noseShape = together(
      0.012,
      stick([0, 0.004, 0.094], [0, -0.028, 0.116], 0.009, 0.013 * nose),
      ellipsoid(
        [0, -0.031, 0.119],
        [0.0175 * nose, 0.0155 * nose, 0.0165 * nose],
      ),
      ...both((s) => ball([0.0145 * s * nose, -0.035, 0.107], 0.0105 * nose)),
    );
    const ears = both((s) => {
      const outer = ellipsoid([0.1 * s, -0.012, -0.012], [0.012, 0.032, 0.022]);
      const hollow = ellipsoid(
        [0.114 * s, -0.008, -0.008],
        [0.009, 0.02, 0.013],
      );
      return (x, y, z) => crop(outer(x, y, z), -hollow(x, y, z), 0.006);
    });
    this.surface = (x, y, z) => {
      let d = smooth(x, y, z);
      for (const socket of sockets) d = crop(d, -socket(x, y, z), 0.022);
      d = blend(d, noseShape(x, y, z), 0.014);
      for (const ear of ears) d = blend(d, ear(x, y, z), 0.01);
      return d;
    };
    this.addSkin();
    this.addEyes();
    this.addFeatures();
  }

  private add(
    shape: Shape,
    bounds: readonly [Vec, Vec],
    triangles: number,
    colour: Colour,
    cell = HAIR_CELL,
  ) {
    this.sculpture.add({
      shape: placed(shape),
      bounds: [place(bounds[0]), place(bounds[1])],
      cell,
      triangles,
      colour,
      bind: onHead,
    });
  }

  /** The point of the face at a place seen from the front. */
  private onFace(x: number, y: number, lift = 0): Vec {
    let low = 0;
    let high = 0.16;
    for (let i = 0; i < 24; i++) {
      const z = (low + high) / 2;
      if (this.surface(x, y, z) < 0) low = z;
      else high = z;
    }
    return [x, y, low + lift];
  }

  private addSkin() {
    const { skin, blush, eyeSize } = this.face;
    const base = linear(skin);
    const pink = linear(blush);
    // Lids are part of the skin, so they close over the eyes smoothly.
    const lids = both((s) => {
      const lid = ellipsoid(
        [EYE[0] * s, EYE[1], EYE[2] - 0.001],
        [0.0268 * eyeSize, 0.0318 * eyeSize, 0.0268 * eyeSize],
      );
      const upper = EYE[1] + LID * eyeSize;
      const lower = EYE[1] - 0.026 * eyeSize;
      return (x, y, z) => {
        const slope = (x * s - EYE[0]) * 0.04;
        const outside = Math.min(upper - slope - y, y - lower + slope);
        return crop(lid(x, y, z), outside, 0.003);
      };
    });
    const shape: Shape = (x, y, z) =>
      blend(
        blend(this.surface(x, y, z), lids[0]!(x, y, z), 0.005),
        lids[1]!(x, y, z),
        0.005,
      );
    const colour = (p: Vec): Rgb => {
      const [x, y, z] = unplaced(p);
      const spot = (cx: number, cy: number, cz: number, size: number) =>
        1 -
        smoothstep(0.2, 1, Math.hypot(Math.abs(x) - cx, y - cy, z - cz) / size);
      const amount =
        0.55 * spot(0.052, -0.036, 0.085, 0.036) +
        0.45 * spot(0, -0.032, 0.135, 0.026) +
        0.45 * spot(0.108, -0.012, -0.01, 0.034);
      return mixColour(base, pink, clamp(amount));
    };
    this.add(
      shape,
      [
        [-0.135, -0.155, -0.14],
        [0.135, 0.155, 0.155],
      ],
      2100,
      colour,
      0.0036,
    );
  }

  private addEyes() {
    const { eyes, eyeSize, lashes } = this.face;
    const iris = linear(eyes);
    for (const s of [1, -1] as const) {
      const centre: Vec = [EYE[0] * s, EYE[1], EYE[2]];
      const radii: Vec = [0.0245 * eyeSize, 0.0295 * eyeSize, 0.0245 * eyeSize];
      this.sculpture.add({
        shape: placed(ellipsoid(centre, radii)),
        bounds: [
          place([centre[0] - 0.035, centre[1] - 0.04, 0.045]),
          place([centre[0] + 0.035, centre[1] + 0.04, 0.115]),
        ],
        cell: 0.004,
        triangles: 150,
        colour: '#fbf6ee',
        bind: onHead,
        shaded: false,
      });
      // Looks slightly upwards, towards the owner's camera.
      const gaze: Point2 = [-0.0015 * s, 0.0035];
      const disc = (
        radius: number,
        [dx, dy]: Point2,
        lift: number,
        colour: Colour,
        sides: number,
      ) => {
        this.sculpture.addPatch({
          at: (u, v) => {
            const x = dx + u * radius;
            const y = dy + v * radius;
            const z = Math.sqrt(
              Math.max(1 - (x / radii[0]) ** 2 - (y / radii[1]) ** 2, 0),
            );
            return place([
              centre[0] + x,
              centre[1] + y,
              centre[2] + z * radii[2] + lift,
            ]);
          },
          normal: [0, 0.2, 0.98],
          colour,
          bind: onHead,
          sides,
        });
      };
      const [gx, gy] = gaze;
      const size = 0.0152 * eyeSize;
      disc(size, gaze, 0.0012, mixColourFn(iris, 0.45), 18);
      disc(size * 0.84, gaze, 0.0018, eyes, 18);
      disc(size * 0.54, gaze, 0.0024, '#120c0a', 14);
      disc(size * 0.24, [gx + 0.0045, gy + 0.0055], 0.003, '#ffffff', 8);
      const lid = (t: number): Vec => {
        const angle = mix(0.12, 0.88, t) * Math.PI;
        const x = Math.cos(angle) * 0.0205 * eyeSize;
        const y = LID * eyeSize - x * 0.04;
        const z = Math.sqrt(
          Math.max(
            1 - (x / (0.0268 * eyeSize)) ** 2 - (y / (0.0318 * eyeSize)) ** 2,
            0,
          ),
        );
        return place([
          centre[0] + x * s,
          centre[1] + y,
          centre[2] + z * 0.0268 * eyeSize,
        ]);
      };
      const line = [0, 0.2, 0.4, 0.6, 0.8, 1].map(lid);
      if (lashes) {
        const outer = line[0]!;
        line[0] = [outer[0] + 0.006 * s, outer[1] + 0.005, outer[2] - 0.004];
      }
      this.sculpture.addTube({
        points: line,
        radius: (t) =>
          lashes
            ? mix(0.0028, 0.0013, t)
            : 0.0013 + 0.0005 * Math.sin(t * Math.PI),
        colour: '#2a1a14',
        bind: onHead,
        sides: 5,
        steps: 2,
      });
    }
  }

  private addFeatures() {
    const { brows, lips, freckles } = this.face;
    for (const s of [1, -1] as const) {
      const y = 0.05 + brows.lift + (s < 0 ? 0.003 : 0);
      this.sculpture.addTube({
        points: [
          [0.017, y + 0.003],
          [0.031, y + 0.0085],
          [0.049, y + 0.007],
          [0.067, y - 0.005],
        ].map(([bx, by]) => place(this.onFace(bx! * s, by!, 0.0015))),
        radius: (t) =>
          brows.thickness * Math.sin(mix(0.32, 0.93, t) * Math.PI) ** 0.7,
        colour: brows.colour,
        bind: onHead,
        depth: 0.7,
        sides: 6,
      });
    }
    // A closed smile, slightly higher on one side.
    const smile: readonly Point2[] = [
      [-0.03, -0.069],
      [-0.018, -0.0775],
      [0, -0.081],
      [0.018, -0.0765],
      [0.031, -0.066],
    ];
    const mouth = smile.map(([x, y]) => place(this.onFace(x, y, 0.0005)));
    if (lips.thickness > 0) {
      for (const [offset, size] of [
        [0.0032, 0.75],
        [-0.0042, 1],
      ] as const) {
        this.sculpture.addTube({
          points: smile.map(([x, y]) =>
            place(this.onFace(x * 0.8, y + offset + Math.abs(x) * 0.05, 0)),
          ),
          radius: (t) =>
            lips.thickness * size * Math.sin(mix(0.06, 0.94, t) * Math.PI),
          colour: lips.colour,
          bind: onHead,
          depth: 0.7,
        });
      }
    }
    this.sculpture.addTube({
      points: mouth,
      radius: (t) => 0.0011 + 0.0011 * Math.sin(t * Math.PI),
      colour: '#5a261f',
      bind: onHead,
      sides: 5,
    });
    if (freckles) {
      const spots: readonly Point2[] = [
        [0.03, -0.03],
        [0.04, -0.036],
        [0.05, -0.029],
        [0.058, -0.038],
        [0.045, -0.046],
        [0.034, -0.043],
        [0.009, -0.012],
      ];
      for (const s of [1, -1])
        for (const [x, y] of spots) {
          const [cx, cy, cz] = this.onFace(x * s, y + 0.001 * s, 0.0008);
          const nx = clamp(cx * 7, -0.6, 0.6);
          this.sculpture.addPatch({
            at: (u, v) =>
              place([cx + u * 0.0019, cy + v * 0.0019, cz - nx * u * 0.0019]),
            normal: unit([nx, 0, 1]),
            colour: freckles,
            bind: onHead,
            sides: 6,
          });
        }
    }
  }

  addBeard(colour: string, thickness: number, length: number) {
    // Upper edge of the beard, from the ears to the middle of the face.
    const edge = curve([
      [-0.03, 0.012],
      [0.004, 0.006],
      [0.03, -0.03],
      [0.06, -0.06],
      [0.09, -0.06],
    ]);
    const chin = ellipsoid(
      [0, -0.106 - length * 0.4, 0.045],
      [0.05 + length * 0.4, 0.031 + length * 0.6, 0.042 + length * 0.2],
    );
    const shape: Shape = (x, y, z) => {
      const skin = this.surface(x, y, z);
      const top = y - edge(z);
      // Thin at the edge, so the beard grows out of the skin.
      const grown = smoothstep(0.004, 0.034, -top);
      const full = blend(
        skin - mix(0.0015, thickness, grown),
        chin(x, y, z),
        0.03,
      );
      const back = -0.022 - z;
      const ridge =
        0.0009 * Math.sin(x * 330 + y * 60) * Math.sin(y * 260 + z * 90);
      let d = crop(full + ridge, Math.max(top, back), 0.004);
      // Leaves the lips free.
      const lip = Math.hypot(x / 0.029, (y + 0.0845 - x * x * 9) / 0.0105) - 1;
      d = crop(d, -Math.max(lip * 0.01, 0.05 - z), 0.004);
      return d;
    };
    this.add(
      shape,
      [
        [-0.14, -0.2 - length, -0.05],
        [0.14, 0.04, 0.15],
      ],
      1000,
      colour,
      0.004,
    );
    // The moustache.
    const [, , lipZ] = this.onFace(0, -0.062);
    const moustache = together(
      0.008,
      ...both((s) =>
        strand(
          [
            [0.002 * s, -0.0595, lipZ - 0.001],
            [0.021 * s, -0.0615, lipZ - 0.006],
            [0.04 * s, -0.074, lipZ - 0.023],
          ],
          0.0065 + thickness * 0.2,
          0.008 + thickness * 0.2,
          0.006,
        ),
      ),
    );
    this.add(
      moustache,
      [
        [-0.06, -0.1, 0.05],
        [0.06, -0.035, 0.15],
      ],
      240,
      colour,
      0.0035,
    );
  }

  addGlasses(round: boolean, colour = '#1d1a1a') {
    const z = 0.1165 + 0.004 * this.face.nose;
    const halfWidth = round ? 0.031 : 0.0325;
    const halfHeight = round ? 0.0305 : 0.0265;
    const power = round ? 2.2 : 4;
    const centreX = 0.0385;
    for (const s of [1, -1]) {
      const rim = Array.from({ length: 22 }, (_, i): Vec => {
        const angle = (i / 22) * Math.PI * 2;
        const bend = (value: number) =>
          Math.sign(value) * Math.abs(value) ** (2 / power);
        const x = centreX + bend(Math.cos(angle)) * halfWidth;
        const y = 0.008 + bend(Math.sin(angle)) * halfHeight;
        return place([x * s, y, z - Math.max(x - 0.03, 0) * 0.28]);
      });
      this.sculpture.addTube({
        points: rim,
        radius: 0.0036,
        colour,
        bind: onHead,
        closed: true,
        sides: 6,
      });
      const outer = centreX + halfWidth;
      this.sculpture.addTube({
        points: [
          place([outer * s, 0.014, z - 0.012]),
          place([(outer + 0.017) * s, 0.014, 0.075]),
          place([0.102 * s, 0.012, 0.01]),
        ],
        radius: 0.0033,
        colour,
        bind: onHead,
        sides: 5,
        steps: 2,
      });
    }
    this.sculpture.addTube({
      points: [
        place([-0.008, 0.012, z]),
        place([0, 0.0155, z + 0.003]),
        place([0.008, 0.012, z]),
      ],
      radius: 0.0033,
      colour,
      bind: onHead,
      sides: 5,
    });
  }

  /**
   * Hair lying on the skull. The lower edge is given from the back of the
   * head (negative) to the forehead.
   */
  private cap(thickness: number, edge: readonly Point2[], part = 0): Shape {
    const line = curve(edge);
    return (x, y, z) => {
      const above = line(z) + part * x - y;
      return crop(SKULL(x, y, z) - thickness, above, 0.008);
    };
  }

  /** Points spread evenly over the skull where hair grows. */
  private scalp(count: number, lift: number, edge: readonly Point2[]): Vec[] {
    const line = curve(edge);
    const points: Vec[] = [];
    for (let i = 0; i < count; i++) {
      const v = 1 - (2 * (i + 0.5)) / count;
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      const r = Math.sqrt(1 - v * v);
      const p: Vec = [
        Math.cos(angle) * r * (0.098 + lift),
        0.034 + v * (0.106 + lift),
        -0.012 + Math.sin(angle) * r * (0.112 + lift),
      ];
      if (p[1] > line(p[2]) + 0.008) points.push(p);
    }
    return points;
  }

  addShortHair(colour: string) {
    this.add(this.cap(0.005, SHORT_EDGE), HAIR_BOUNDS, 520, colour);
  }

  addCurls(colour: string, size: number, lift: number, count: number) {
    const curls = this.scalp(count, lift, SHORT_EDGE).map((p, i) =>
      ball(p, size * (0.82 + 0.36 * pseudo(i))),
    );
    const cap = this.cap(lift, SHORT_EDGE);
    this.add(
      (x, y, z) => {
        const base = cap(x, y, z);
        if (base > size * 2.5) return base - size;
        let d = base;
        for (const curl of curls) d = blend(d, curl(x, y, z), size * 0.32);
        return d;
      },
      HAIR_BOUNDS,
      2300,
      colour,
    );
  }

  /** Volume swept up from the forehead and over to one side. */
  addSweptHair(colour: string) {
    // Each lock rises from the forehead, curls over and falls to the side.
    const locks = Array.from({ length: 11 }, (_, i) => {
      const x = mix(-0.074, 0.07, i / 10);
      const arch = x * x * 6;
      const vary = (n: number) => (pseudo(i * 3 + n) - 0.5) * 0.02;
      return strand(
        [
          [x, 0.086 - arch * 0.7, 0.08 - Math.abs(x) * 0.36],
          [
            x * 1.05 - 0.006,
            0.122 - arch * 0.5 + vary(0),
            0.092 - Math.abs(x) * 0.3,
          ],
          [x + 0.016 + vary(1), 0.156 - arch + vary(2), 0.05 + vary(3)],
          [x + 0.034, 0.15 - arch * 1.1, -0.004 + vary(4)],
          [x * 0.95 + 0.018 + vary(5), 0.144 - arch * 1.2, -0.05],
          [x * 0.85, 0.096 - arch, -0.106],
        ],
        0.01,
        0.0215 + vary(6) * 0.3,
        0.009,
        5,
      );
    });
    const sides = both((s) =>
      strand(
        [
          [0.088 * s, 0.06, 0.045],
          [0.101 * s, 0.075, -0.01],
          [0.088 * s, 0.05, -0.07],
        ],
        0.008,
        0.017,
        0.01,
      ),
    );
    const cap = this.cap(0.009, SHORT_EDGE);
    this.add(
      together(0.007, cap, ...locks, ...sides),
      HAIR_BOUNDS,
      1900,
      colour,
    );
  }

  /** A receding hairline: full at the sides and a small tuft on top. */
  addRecedingHair(colour: string) {
    const edge = curve(SHORT_EDGE);
    const top = curve([
      [-0.12, 0.11],
      [-0.07, 0.108],
      [-0.02, 0.092],
      [0.03, 0.074],
      [0.06, 0.06],
    ]);
    const curls = this.scalp(150, 0.008, SHORT_EDGE)
      .filter(([, y, z]) => y < top(z) - 0.006)
      .map((p, i) => ball(p, 0.0135 + 0.005 * pseudo(i)));
    const band: Shape = (x, y, z) =>
      crop(SKULL(x, y, z) - 0.009, Math.max(edge(z) - y, y - top(z)), 0.012);
    const tuft = [-0.022, -0.004, 0.014].map((x, i) =>
      strand(
        [
          [x, 0.128, 0.03],
          [x + 0.004, 0.142 + i * 0.002, 0.018],
          [x + 0.016, 0.144, -0.012],
          [x + 0.022, 0.132, -0.045],
        ],
        0.006,
        0.0125,
        0.006,
      ),
    );
    this.add(
      together(0.006, band, ...curls, ...tuft),
      HAIR_BOUNDS,
      1500,
      colour,
    );
  }

  /** A chin-length bob with a side parting. */
  addBob(colour: string) {
    const crown = ellipsoid([0, 0.036, -0.016], [0.119, 0.124, 0.128]);
    const lower = ellipsoid([0, -0.062, -0.016], [0.137, 0.105, 0.122]);
    const opening = ellipsoid([-0.004, -0.04, 0.125], [0.086, 0.132, 0.115]);
    const fringe = strand(
      [
        [-0.034, 0.138, 0.055],
        [0.012, 0.118, 0.1],
        [0.062, 0.066, 0.099],
        [0.1, 0.0, 0.062],
        [0.116, -0.07, 0.034],
      ],
      0.014,
      0.03,
      0.016,
      6,
    );
    const other = strand(
      [
        [-0.034, 0.138, 0.05],
        [-0.075, 0.1, 0.07],
        [-0.108, 0.03, 0.05],
        [-0.119, -0.06, 0.034],
      ],
      0.014,
      0.026,
      0.017,
      6,
    );
    this.add(
      (x, y, z) => {
        let d = blend(crown(x, y, z), lower(x, y, z), 0.05);
        d = crop(d, -opening(x, y, z), 0.02);
        d = blend(d, fringe(x, y, z), 0.014);
        d = blend(d, other(x, y, z), 0.014);
        // Fine grooves from the parting downwards.
        const angle = Math.atan2(z + 0.016, x + 0.03 * smoothstep(0, 0.14, y));
        d += 0.0016 * Math.sin(angle * 17) * smoothstep(0.16, 0.05, y);
        const cut = -0.118 - 0.018 * smoothstep(-0.04, 0.07, z) - y;
        return crop(d, cut, 0.026);
      },
      [
        [-0.165, -0.165, -0.165],
        [0.165, 0.185, 0.145],
      ],
      1900,
      colour,
    );
  }

  /** Long waves falling to the shoulders. */
  addWaves(colour: string, light: string) {
    const crown = ellipsoid([0, 0.04, -0.018], [0.116, 0.124, 0.126]);
    const opening = ellipsoid([-0.006, -0.05, 0.128], [0.08, 0.13, 0.112]);
    const locks: Shape[] = [];
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const angle = mix(-0.2, Math.PI + 0.2, t);
      const cx = Math.cos(angle);
      const cz = -Math.sin(angle);
      const wave = (y: number, out: number, phase: number): Vec => {
        const swing = 0.012 * Math.sin(phase + i * 1.9);
        return [
          cx * out + swing * cz,
          y,
          -0.012 + cz * out * 0.95 + swing * cx,
        ];
      };
      locks.push(
        strand(
          [
            wave(0.085, 0.098, 0),
            wave(0.02, 0.122, 1.6),
            wave(-0.05, 0.131, 3.4),
            wave(-0.115, 0.136, 5.2),
            wave(-0.165 - 0.018 * pseudo(i), 0.128, 7),
          ],
          0.012,
          0.03,
          0.012 + 0.008 * pseudo(i + 7),
          5,
        ),
      );
    }
    const fringe = [
      strand(
        [
          [-0.03, 0.142, 0.052],
          [0.02, 0.132, 0.1],
          [0.072, 0.074, 0.102],
          [0.104, 0.004, 0.07],
          [0.114, -0.06, 0.056],
          [0.132, -0.125, 0.04],
        ],
        0.014,
        0.031,
        0.017,
        6,
      ),
      strand(
        [
          [-0.032, 0.142, 0.05],
          [-0.076, 0.112, 0.074],
          [-0.108, 0.034, 0.06],
          [-0.112, -0.05, 0.052],
          [-0.132, -0.12, 0.034],
        ],
        0.014,
        0.028,
        0.017,
        6,
      ),
    ];
    const back = ellipsoid([0, -0.06, -0.035], [0.105, 0.115, 0.09]);
    const [dark, bright] = [linear(colour), linear(light)];
    this.add(
      (x, y, z) => {
        let d = blend(crown(x, y, z), back(x, y, z), 0.04);
        d = crop(d, -opening(x, y, z), 0.02);
        for (const lock of [...locks, ...fringe])
          d = blend(d, lock(x, y, z), 0.009);
        return d;
      },
      [
        [-0.185, -0.215, -0.185],
        [0.185, 0.19, 0.155],
      ],
      3000,
      (p) => {
        const [x, y, z] = unplaced(p);
        const streak = 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 9 + y * 26);
        return mixColour(dark, bright, streak * 0.8);
      },
      0.005,
    );
  }

  /** Pulled back into a large curly ponytail. */
  addPonytail(colour: string, light: string) {
    const sweep = Array.from({ length: 9 }, (_, i) => {
      const x = mix(-0.075, 0.075, i / 8);
      const height = 0.09 - x * x * 5;
      return strand(
        [
          [x, height, 0.082 - Math.abs(x) * 0.42],
          [x * 1.15, height + 0.046 - x * x * 2, 0.045 - Math.abs(x) * 0.2],
          [x * 1.0, 0.128 - x * x * 6, -0.045],
          [x * 0.3 - 0.006, 0.082, -0.118],
        ],
        0.01,
        0.0185,
        0.012,
      );
    });
    const sides = both((s) =>
      strand(
        [
          [0.09 * s, 0.03, 0.036],
          [0.104 * s, 0.045, -0.012],
          [0.07 * s, 0.07, -0.09],
        ],
        0.007,
        0.016,
        0.014,
      ),
    );
    // A cloud of curls, with ringlets hanging from its lower half.
    const curls: Shape[] = [];
    const count = 74;
    for (let i = 0; i < count; i++) {
      const v = 1 - (2 * (i + 0.5)) / count;
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      const r = Math.sqrt(1 - v * v);
      const reach = 0.92 + 0.22 * pseudo(i);
      const p: Vec = [
        -0.004 + Math.cos(angle) * r * 0.096 * reach,
        0.03 + v * 0.115 * reach,
        -0.2 + Math.sin(angle) * r * 0.075 * reach,
      ];
      curls.push(ball(p, 0.0235 + 0.009 * pseudo(i + 5)));
      if (v > -0.15 || i % 2 === 0) continue;
      const ringlet = Array.from({ length: 8 }, (_, n): Vec => {
        const turn = n * 1.9 + i;
        return [
          p[0] * (1 + 0.03 * n) + Math.cos(turn) * 0.0125,
          p[1] - n * (0.0085 + 0.005 * pseudo(i + 2)),
          p[2] + Math.sin(turn) * 0.0125,
        ];
      });
      curls.push(strand(ringlet, 0.014, 0.0155, 0.008, 2));
    }
    const wisps = both((s) =>
      strand(
        [
          [0.074 * s, 0.066, 0.052],
          [0.098 * s, 0.03, 0.05],
          [0.092 * s, -0.012, 0.052],
          [0.1 * s, -0.045, 0.043],
        ],
        0.005,
        0.0075,
        0.003,
      ),
    );
    const cap = this.cap(0.008, SHORT_EDGE);
    const [dark, bright] = [linear(colour), linear(light)];
    const tint = (p: Vec) => {
      const [x, y, z] = unplaced(p);
      const streak = 0.5 + 0.5 * Math.sin(x * 95 + y * 60) * Math.cos(z * 80);
      return mixColour(dark, bright, streak * 0.75);
    };
    this.add(
      together(0.006, cap, ...sweep, ...sides, ...wisps),
      HAIR_BOUNDS,
      1700,
      tint,
    );
    this.add(
      together(
        0.006,
        ellipsoid([-0.004, 0.03, -0.195], [0.088, 0.11, 0.072]),
        ball([-0.002, 0.085, -0.12], 0.04),
        ...curls,
      ),
      [
        [-0.175, -0.24, -0.34],
        [0.175, 0.23, -0.05],
      ],
      3300,
      tint,
      0.005,
    );
  }

  addEarrings(kind: 'pearl' | 'hoop', colour: string) {
    for (const s of [1, -1]) {
      if (kind === 'pearl') {
        this.add(
          ball([0.103 * s, -0.05, -0.004], 0.0095),
          [
            [0.103 * s - 0.016, -0.066, -0.02],
            [0.103 * s + 0.016, -0.034, 0.012],
          ],
          70,
          colour,
          0.003,
        );
        continue;
      }
      const ring = Array.from({ length: 12 }, (_, i): Vec => {
        const angle = (i / 12) * Math.PI * 2;
        return place([
          (0.105 + 0.003 * Math.cos(angle)) * s,
          -0.062 + Math.sin(angle) * 0.017,
          Math.cos(angle) * 0.014,
        ]);
      });
      this.sculpture.addTube({
        points: ring,
        radius: 0.0032,
        colour,
        bind: onHead,
        closed: true,
        sides: 5,
      });
    }
  }
}

const SHORT_EDGE: readonly Point2[] = [
  [-0.12, -0.05],
  [-0.06, -0.045],
  [-0.03, 0.018],
  [-0.008, 0.026],
  [0.004, 0.005],
  [0.022, 0.01],
  [0.036, 0.056],
  [0.055, 0.076],
  [0.09, 0.084],
];
const HAIR_BOUNDS = [
  [-0.175, -0.1, -0.2],
  [0.175, 0.225, 0.165],
] as const satisfies readonly [Vec, Vec];

/** Repeatable variation, so every build gives the same characters. */
function pseudo(seed: number): number {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
}

function mixColourFn(colour: Rgb, darker: number): Colour {
  const result: Rgb = [
    colour[0] * darker,
    colour[1] * darker,
    colour[2] * darker,
  ];
  return () => result;
}
