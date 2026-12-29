import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAX_TILT } from '../camera.ts';
import type { Asset } from './common.ts';
import { ACCENT, type Part } from './parts.ts';

/** How finely curves are drawn. 'full' is the approved look. */
export type Detail = 'full' | 'simple';

/** Rounding smaller than this is invisible, so plain boxes are used. */
const MIN_ROUND = 0.015;

/** A cylinder with rounded rims, standing on the origin's centre. */
function softCylinder(
  radius: number,
  height: number,
  round: number,
  detail: Detail,
) {
  const edgeSteps = detail === 'full' ? 2 : 1;
  const r = Math.min(round, radius * 0.9, height / 2);
  const outline = [new Vector2(0, -height / 2)];
  for (const [centre, start] of [
    [-height / 2 + r, -Math.PI / 2],
    [height / 2 - r, 0],
  ] as const) {
    for (let i = 0; i <= edgeSteps; i++) {
      const angle = start + (i / edgeSteps) * (Math.PI / 2);
      outline.push(
        new Vector2(
          radius - r + Math.cos(angle) * r,
          centre + Math.sin(angle) * r,
        ),
      );
    }
  }
  outline.push(new Vector2(0, height / 2));
  const wide = radius > 0.1;
  const segments =
    detail === 'full' ? (wide ? 24 : 10) : radius > 0.3 ? 18 : wide ? 12 : 6;
  return new LatheGeometry(outline, segments);
}

/** Small spheres need fewer triangles. The tiniest look like moss or beads. */
function sphereDetail(size: number, detail: Detail): number {
  if (detail === 'simple') return size > 0.4 ? 2 : size >= 0.15 ? 1 : 0;
  if (size > 0.15) return 2;
  return size >= 0.06 ? 1 : 0;
}

/** A pointed leaf, bent forwards, with both faces. Its base is the origin. */
function leafShape(
  width: number,
  length: number,
  bend: number,
  detail: Detail,
) {
  const STEPS = detail === 'full' ? 4 : 2;
  const rows = Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS;
    return {
      half: (width / 2) * Math.sin(Math.PI * t ** 0.75) ** 0.8 || 0,
      y: bend > 0 ? (Math.sin(bend * t) / bend) * length : t * length,
      z: bend > 0 ? ((1 - Math.cos(bend * t)) / bend) * length : 0,
    };
  });
  const points: number[] = [];
  const triangle = (...corners: (readonly [number, number, number])[]) => {
    points.push(...corners.flat(), ...[...corners].reverse().flat());
  };
  for (let i = 0; i < STEPS; i++) {
    const [a, b] = [rows[i]!, rows[i + 1]!];
    for (const side of [-1, 1]) {
      // The edges are raised a little, which makes the middle vein visible.
      const edge = ({ half, y, z }: typeof a) =>
        [side * half, y, z + half * 0.35] as const;
      const vein = ({ y, z }: typeof a) => [0, y, z] as const;
      if (i > 0) triangle(vein(a), edge(a), edge(b));
      triangle(vein(a), edge(b), vein(b));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const HALO_STRENGTH = 0.62;

/** A flat rounded area whose opacity fades to nothing at the edge. */
function haloShape(width: number, depth: number, reach: number, color: Color) {
  const CORNER = 5;
  const outline = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ].flatMap(([sx, sz], corner) =>
    Array.from({ length: CORNER + 1 }, (_, i) => {
      const angle = ((corner + i / CORNER) * Math.PI) / 2;
      const inner = [(sx! * width) / 2, (sz! * depth) / 2] as const;
      const ring = (share: number) =>
        [
          inner[0] + Math.cos(angle) * reach * share,
          inner[1] + Math.sin(angle) * reach * share,
        ] as const;
      return { inner, middle: ring(0.4), outer: ring(1) };
    }),
  );
  const positions: number[] = [];
  const colors: number[] = [];
  const add = (
    corners: readonly (readonly [readonly [number, number], number])[],
  ) => {
    for (const [[x, z], alpha] of corners) {
      positions.push(x, 0, z);
      colors.push(color.r, color.g, color.b, alpha * HALO_STRENGTH);
    }
  };
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    // Two rings give a softer, curved fade.
    add([
      [[0, 0], 1],
      [b.inner, 1],
      [a.inner, 1],
    ]);
    add([
      [a.inner, 1],
      [b.inner, 1],
      [b.middle, 0.42],
    ]);
    add([
      [a.inner, 1],
      [b.middle, 0.42],
      [a.middle, 0.42],
    ]);
    add([
      [a.middle, 0.42],
      [b.middle, 0.42],
      [b.outer, 0],
    ]);
    add([
      [a.middle, 0.42],
      [b.outer, 0],
      [a.outer, 0],
    ]);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  return geometry;
}

function shape(
  { shape, size, round, color }: Part,
  detail: Detail,
): BufferGeometry {
  const [width, height, depth] = size;
  switch (shape) {
    case 'leaf':
      return leafShape(width, height, depth, detail);
    case 'halo':
      return haloShape(width, depth, round, new Color(color));
    case 'cylinder':
      return softCylinder(width / 2, height, round, detail);
    case 'sphere':
      return new IcosahedronGeometry(
        0.5,
        sphereDetail(Math.min(width, height, depth), detail),
      ).scale(width, height, depth);
    case 'box': {
      const radius = Math.min(round, Math.min(width, height, depth) / 2);
      const soft = radius > 0.04;
      return radius >= MIN_ROUND && (soft || detail === 'full')
        ? new RoundedBoxGeometry(
            width,
            height,
            depth,
            soft && detail === 'full' ? 2 : 1,
            radius,
          )
        : new BoxGeometry(width, height, depth);
    }
  }
}

/** Slightly darker towards the floor, which makes furniture look grounded. */
const groundShade = (y: number) =>
  0.78 + 0.22 * Math.min(Math.max(y, 0) / 0.6, 1);

/**
 * Triangles in compact number formats: whole-number normals and colours need
 * less than half the graphics memory of ordinary ones and look the same.
 */
export interface MeshData {
  positions: Float32Array;
  /** Four numbers per corner, which graphics chips read fastest. */
  normals: Int8Array;
  /** Red, green, blue and opacity. */
  colors: Uint16Array;
  index: Uint32Array;
}

export const COLOR_MAX = 65_535;
const NORMAL_MAX = 127;

/** A shape at the origin, with every corner stored once. */
interface Template {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array | null;
  index: number[];
}

/** Stores equal corners once and drops triangles without any area. */
function shareCorners(geometry: BufferGeometry): Template {
  const position = geometry.getAttribute('position').array as Float32Array;
  const normal = geometry.getAttribute('normal').array as Float32Array;
  const color = geometry.hasAttribute('color')
    ? (geometry.getAttribute('color').array as Float32Array)
    : null;
  const corners = geometry.index?.array;
  const count = position.length / 3;
  const seen = new Map<number, number[]>();
  const kept: number[] = [];
  const remap = new Uint32Array(count);
  const same = (a: number, b: number) => {
    for (let k = 0; k < 3; k++) {
      if (position[a * 3 + k] !== position[b * 3 + k]) return false;
      if (Math.abs(normal[a * 3 + k]! - normal[b * 3 + k]!) > 1e-3) {
        return false;
      }
    }
    return !color || color[a * 4 + 3] === color[b * 4 + 3];
  };
  for (let i = 0; i < count; i++) {
    const key =
      position[i * 3]! * 73_856.093 +
      position[i * 3 + 1]! * 19_349.663 +
      position[i * 3 + 2]! * 83_492.791;
    const candidates = seen.get(key);
    const match = candidates?.find((j) => same(kept[j]!, i));
    if (match !== undefined) {
      remap[i] = match;
      continue;
    }
    remap[i] = kept.length;
    if (candidates) candidates.push(kept.length);
    else seen.set(key, [kept.length]);
    kept.push(i);
  }
  const pick = (source: Float32Array, size: number) => {
    const result = new Float32Array(kept.length * size);
    kept.forEach((from, to) => {
      for (let k = 0; k < size; k++) {
        result[to * size + k] = source[from * size + k]!;
      }
    });
    return result;
  };
  const positions = pick(position, 3);
  const index: number[] = [];
  const total = corners?.length ?? count;
  for (let i = 0; i < total; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => remap[corners?.[i + k] ?? i + k]!);
    if (doubleArea(positions, a!, b!, c!).size > 1e-10) index.push(a!, b!, c!);
  }
  return {
    positions,
    normals: pick(normal, 3),
    colors: color && pick(color, 4),
    index,
  };
}

/** Upward share and size of the vector that a triangle faces along. */
function doubleArea(p: Float32Array, a: number, b: number, c: number) {
  const ux = p[b * 3]! - p[a * 3]!;
  const uy = p[b * 3 + 1]! - p[a * 3 + 1]!;
  const uz = p[b * 3 + 2]! - p[a * 3 + 2]!;
  const vx = p[c * 3]! - p[a * 3]!;
  const vy = p[c * 3 + 1]! - p[a * 3 + 1]!;
  const vz = p[c * 3 + 2]! - p[a * 3 + 2]!;
  const x = uy * vz - uz * vy;
  const y = uz * vx - ux * vz;
  const z = ux * vy - uy * vx;
  return { size: Math.hypot(x, y, z), up: y, sideways: Math.hypot(x, z) };
}

const LOWEST_VIEW = Math.PI / 2 - MAX_TILT;

/**
 * Whether any allowed camera position sees this side of a triangle. The camera
 * and the sun are always above the floor, so undersides are never seen.
 */
export function canBeSeen({ up, sideways }: { up: number; sideways: number }) {
  return up * Math.sin(LOWEST_VIEW) + sideways * Math.cos(LOWEST_VIEW) > 0;
}

export type Finish = 'body' | 'accent' | 'glass' | 'glow' | 'halo';

/**
 * Parts grouped by how they are drawn. 'body' has fixed colours and 'accent'
 * takes the colour of each placement.
 */
export type AssetMeshes = Partial<Record<Finish, MeshData>>;

/** Returns a function that models assets. Equal shapes are calculated once. */
export function createAssetBuilder(detail: Detail) {
  const templates = new Map<string, Template>();
  const templateFor = (part: Part) => {
    const key = [
      part.shape,
      ...part.size,
      part.round,
      part.shape === 'halo' && part.color,
    ].join();
    const known = templates.get(key);
    if (known) return known;
    const created = shareCorners(shape(part, detail));
    templates.set(key, created);
    return created;
  };

  const join = (parts: readonly Part[], grounded: boolean): MeshData => {
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const index: number[] = [];
    const point = new Vector3();
    const color = new Color();
    for (const part of parts) {
      const template = templateFor(part);
      const count = template.positions.length / 3;
      const [x, y, z] = part.at;
      const leaf = part.shape === 'leaf';
      const turn = new Quaternion().setFromEuler(
        new Euler(...(part.tilt ?? [0, 0, 0]), leaf ? 'YXZ' : 'XYZ'),
      );
      const place = new Matrix4().compose(
        // Leaves turn around their base, everything else around its middle.
        new Vector3(x, leaf ? y : y + part.size[1] / 2, z),
        turn,
        new Vector3(1, 1, 1),
      );
      const placed = new Float32Array(template.positions.length);
      for (let i = 0; i < count; i++) {
        point.fromArray(template.positions, i * 3).applyMatrix4(place);
        point.toArray(placed, i * 3);
      }
      color.set(part.color === ACCENT ? '#ffffff' : part.color);
      const shaded = part.finish !== 'glow' && part.shape !== 'halo';
      // The place of each corner in the result, counted from 1.
      const used = new Uint32Array(count);
      const corner = (i: number) => {
        const known = used[i]!;
        if (known > 0) return known - 1;
        const next = positions.length / 3;
        used[i] = next + 1;
        const height = placed[i * 3 + 1]!;
        positions.push(placed[i * 3]!, height, placed[i * 3 + 2]!);
        point.fromArray(template.normals, i * 3).applyQuaternion(turn);
        normals.push(point.x, point.y, point.z);
        const light = shaded && grounded ? groundShade(height) : 1;
        colors.push(
          color.r * light,
          color.g * light,
          color.b * light,
          template.colors?.[i * 4 + 3] ?? 1,
        );
        return next;
      };
      for (let i = 0; i < template.index.length; i += 3) {
        const a = template.index[i]!;
        const b = template.index[i + 1]!;
        const c = template.index[i + 2]!;
        if (canBeSeen(doubleArea(placed, a, b, c))) {
          index.push(corner(a), corner(b), corner(c));
        }
      }
    }
    const count = positions.length / 3;
    const packed = new Int8Array(count * 4);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) {
        packed[i * 4 + k] = Math.round(normals[i * 3 + k]! * NORMAL_MAX);
      }
    }
    const packedColors = new Uint16Array(colors.length);
    for (let i = 0; i < colors.length; i++) {
      packedColors[i] = Math.round(colors[i]! * COLOR_MAX);
    }
    return {
      positions: new Float32Array(positions),
      normals: packed,
      colors: packedColors,
      index: new Uint32Array(index),
    };
  };

  return (asset: Asset): AssetMeshes => {
    const groups = new Map<Finish, Part[]>();
    for (const part of asset.parts) {
      const finish = part.finish ?? (part.color === ACCENT ? 'accent' : 'body');
      const group = groups.get(finish);
      if (group) group.push(part);
      else groups.set(finish, [part]);
    }
    const meshes: AssetMeshes = {};
    for (const [finish, parts] of groups) {
      meshes[finish] = join(parts, asset.footprint !== null);
    }
    return meshes;
  };
}

export function toGeometry(data: MeshData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(data.normals, 4, true));
  geometry.setAttribute('color', new BufferAttribute(data.colors, 4, true));
  const small = data.positions.length / 3 <= COLOR_MAX;
  geometry.setIndex(
    new BufferAttribute(small ? new Uint16Array(data.index) : data.index, 1),
  );
  return geometry;
}
