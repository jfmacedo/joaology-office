// Collects the parts of one character and turns them into a single mesh with
// colours, soft contact shading and links to the skeleton.

import {
  gradient,
  polygonise,
  simplify,
  type Bounds,
  type Mesh,
} from './mesh.ts';
import { clamp, mix, smoothPath, type Shape, type Vec } from './shapes.ts';
import type { BoneName } from './skeleton.ts';

export type Colour = string | ((p: Vec) => Rgb);
export type Rgb = readonly [number, number, number];
export type Weights = Partial<Record<BoneName, number>>;
export type Bind = (p: Vec) => Weights;

export interface Part {
  shape: Shape;
  bounds: Bounds;
  /** Size of the sculpting grid. */
  cell: number;
  /** Triangles to keep, for both sides together if mirrored. */
  triangles: number;
  colour: Colour;
  bind: Bind;
  /** Sculpts only the left side (positive X) and copies it. */
  mirrored?: boolean;
  /** Darkens creases. Off for eyes and other bright details. */
  shaded?: boolean;
}

interface Piece {
  mesh: Mesh;
  simple: Mesh;
  normal: (p: Vec, index: number, simple: boolean) => Vec;
  colour: Colour;
  bind: Bind;
  shaded: boolean;
  solid?: { shape: Shape; bounds: Bounds };
}

export interface Corner {
  position: Vec;
  normal: Vec;
  colour: Rgb;
  weights: Weights;
}
export interface Surface {
  corners: Corner[];
  triangles: number[];
}

/** Hex colour to linear light, as stored in glTF files. */
export function linear(hex: string): Rgb {
  const channel = (from: number) => {
    const c = parseInt(hex.slice(from, from + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}
export const mixColour = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

const SIMPLE_SHARE = 0.36;
/** Hidden this deep inside another part, a triangle can never be seen. */
const HIDDEN_DEPTH = 0.009;

function mirror(mesh: Mesh): Mesh {
  const count = mesh.positions.length / 3;
  const flipped = mesh.triangles.map((id) => id + count);
  for (let i = 0; i < flipped.length; i += 3)
    [flipped[i], flipped[i + 1]] = [flipped[i + 1]!, flipped[i]!];
  return {
    positions: [
      ...mesh.positions,
      ...mesh.positions.map((value, i) => (i % 3 === 0 ? -value : value)),
    ],
    triangles: [...mesh.triangles, ...flipped],
  };
}

const within = ([min, max]: Bounds, p: Vec, margin: number) =>
  ([0, 1, 2] as const).every(
    (k) => p[k] > min[k] - margin && p[k] < max[k] + margin,
  );

export class Sculpture {
  private readonly pieces: Piece[] = [];

  add(part: Part): void {
    const { shape, bounds, cell, triangles, colour, bind } = part;
    const share = part.mirrored ? 0.5 : 1;
    const fine = polygonise(shape, bounds, cell);
    const full = simplify(fine, triangles * share);
    const simple = simplify(full, triangles * share * SIMPLE_SHARE);
    const symmetric: Shape = part.mirrored
      ? (x, y, z) => shape(Math.abs(x), y, z)
      : shape;
    this.pieces.push({
      mesh: part.mirrored ? mirror(full) : full,
      simple: part.mirrored ? mirror(simple) : simple,
      normal: (p) => gradient(symmetric, p, 0.002),
      colour,
      bind,
      shaded: part.shaded ?? true,
      solid: {
        shape: symmetric,
        bounds: part.mirrored
          ? [[-bounds[1][0], bounds[0][1], bounds[0][2]], bounds[1]]
          : bounds,
      },
    });
  }

  /** A thin bent rod, such as a glasses frame, eyebrow or mouth. */
  addTube(options: {
    points: readonly Vec[];
    radius: number | ((t: number) => number);
    colour: Colour;
    bind: Bind;
    closed?: boolean;
    sides?: number;
    steps?: number;
    /** Flattens the rod front to back. */
    depth?: number;
  }): void {
    const { points, colour, bind, closed = false, depth = 1 } = options;
    const build = (sides: number, steps: number) => {
      const path = closed ? points.map((p) => p) : smoothPath(points, steps);
      const rings = path.length;
      const mesh: Mesh = { positions: [], triangles: [] };
      const normals: Vec[] = [];
      path.forEach((p, i) => {
        const before =
          path[closed ? (i + rings - 1) % rings : Math.max(i - 1, 0)]!;
        const after =
          path[closed ? (i + 1) % rings : Math.min(i + 1, rings - 1)]!;
        const along = unit(minus(after, before));
        const front: Vec = Math.abs(along[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
        const side = unit(cross(along, front));
        const out = unit(cross(side, along));
        const t = i / (rings - 1);
        const r =
          typeof options.radius === 'number'
            ? options.radius
            : options.radius(t);
        for (let s = 0; s < sides; s++) {
          const angle = (s / sides) * Math.PI * 2;
          const u = Math.cos(angle);
          const v = Math.sin(angle);
          const n: Vec = [0, 1, 2].map(
            (k) => side[k]! * u + out[k]! * v,
          ) as never;
          normals.push(n);
          mesh.positions.push(
            ...([0, 1, 2] as const).map(
              (k) => p[k] + r * (side[k] * u + out[k] * v * depth),
            ),
          );
        }
      });
      const link = (i: number, j: number) => {
        for (let s = 0; s < sides; s++) {
          const n = (s + 1) % sides;
          const [a, b, c, d] = [
            i * sides + s,
            i * sides + n,
            j * sides + n,
            j * sides + s,
          ];
          mesh.triangles.push(a, c, b, a, d, c);
        }
      };
      for (let i = 0; i < rings - 1; i++) link(i, i + 1);
      if (closed) link(rings - 1, 0);
      else
        for (let s = 1; s < sides - 1; s++) {
          mesh.triangles.push(0, s, s + 1);
          const last = (rings - 1) * sides;
          mesh.triangles.push(last, last + s + 1, last + s);
        }
      return { mesh, normals };
    };
    const full = build(options.sides ?? 6, options.steps ?? 3);
    const simple = build(4, 2);
    this.pieces.push({
      mesh: full.mesh,
      simple: simple.mesh,
      normal: (_, i, isSimple) => (isSimple ? simple : full).normals[i]!,
      colour,
      bind,
      shaded: false,
    });
  }

  /** A round patch on a curved surface, such as an iris or a freckle. */
  addPatch(options: {
    /** Position on the surface for a place in the patch, -1 to 1. */
    at: (u: number, v: number) => Vec;
    normal: Vec;
    colour: Colour;
    bind: Bind;
    sides?: number;
  }): void {
    const { at, colour, bind, sides = 14 } = options;
    const build = (count: number): Mesh => {
      const positions = [...at(0, 0)];
      const triangles: number[] = [];
      for (let s = 0; s < count; s++) {
        const angle = (s / count) * Math.PI * 2;
        positions.push(...at(Math.cos(angle), Math.sin(angle)));
        triangles.push(0, s + 1, ((s + 1) % count) + 1);
      }
      return { positions, triangles };
    };
    this.pieces.push({
      mesh: build(sides),
      simple: build(Math.max(6, sides >> 1)),
      normal: () => options.normal,
      colour,
      bind,
      shaded: false,
    });
  }

  finish(simple: boolean): Surface {
    const surface: Surface = { corners: [], triangles: [] };
    const solids = this.pieces.flatMap((piece) => piece.solid ?? []);
    const nearest = (x: number, y: number, z: number) => {
      let result = Infinity;
      for (const { shape, bounds } of solids)
        if (within(bounds, [x, y, z], 0.03))
          result = Math.min(result, shape(x, y, z));
      return result;
    };
    for (const piece of this.pieces) {
      const source = simple ? piece.simple : piece.mesh;
      const others = solids.filter((solid) => solid !== piece.solid);
      const count = source.positions.length / 3;
      const corners = Array.from({ length: count }, (_, i): Corner => {
        const position = source.positions.slice(
          i * 3,
          i * 3 + 3,
        ) as never as Vec;
        const normal = piece.normal(position, i, simple);
        const base =
          typeof piece.colour === 'string'
            ? linear(piece.colour)
            : piece.colour(position);
        let light = 1;
        if (piece.shaded) {
          let hidden = 0;
          for (const [distance, weight] of [
            [0.008, 0.35],
            [0.02, 0.3],
            [0.045, 0.2],
            [0.09, 0.15],
          ] as const) {
            const free = nearest(
              position[0] + normal[0] * distance,
              position[1] + normal[1] * distance,
              position[2] + normal[2] * distance,
            );
            hidden += weight * clamp((distance - free) / distance);
          }
          light = 1 - 0.5 * clamp(hidden * 1.15);
        }
        return {
          position,
          normal,
          // Creases in skin and cloth stay warm rather than turning grey.
          colour: [base[0] * light ** 0.85, base[1] * light, base[2] * light],
          weights: piece.bind(position),
        };
      });
      const buried = corners.map(({ position }) =>
        others.some(
          ({ shape, bounds }) =>
            within(bounds, position, 0) && shape(...position) < -HIDDEN_DEPTH,
        ),
      );
      const visible: number[] = [];
      for (let i = 0; i < source.triangles.length; i += 3) {
        const ids = source.triangles.slice(i, i + 3);
        if (!ids.every((id) => buried[id])) visible.push(...ids);
      }
      const order = new Map<number, number>();
      for (const id of visible) {
        let next = order.get(id);
        if (next === undefined) {
          next = surface.corners.push(corners[id]!) - 1;
          order.set(id, next);
        }
        surface.triangles.push(next);
      }
    }
    return surface;
  }
}

export const minus = (a: Vec, b: Vec): Vec => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: Vec): Vec => {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};
