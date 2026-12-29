import {
  Color,
  IcosahedronGeometry,
  LatheGeometry,
  Vector2,
  BufferGeometry,
  BoxGeometry,
  Float32BufferAttribute,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Asset } from './common.ts';
import { ACCENT, type Part } from './parts.ts';

const EDGE_STEPS = 2;
/** Rounding smaller than this is invisible, so plain boxes are used. */
const MIN_ROUND = 0.015;

/** A cylinder with rounded rims, standing on the origin's centre. */
function softCylinder(radius: number, height: number, round: number) {
  const r = Math.min(round, radius * 0.9, height / 2);
  const outline = [new Vector2(0, -height / 2)];
  for (const [centre, start] of [
    [-height / 2 + r, -Math.PI / 2],
    [height / 2 - r, 0],
  ] as const) {
    for (let i = 0; i <= EDGE_STEPS; i++) {
      const angle = start + (i / EDGE_STEPS) * (Math.PI / 2);
      outline.push(
        new Vector2(
          radius - r + Math.cos(angle) * r,
          centre + Math.sin(angle) * r,
        ),
      );
    }
  }
  outline.push(new Vector2(0, height / 2));
  return new LatheGeometry(outline, radius > 0.1 ? 24 : 10);
}

/** Small spheres need fewer triangles. The tiniest look like moss or beads. */
function sphereDetail(size: number): number {
  if (size > 0.15) return 2;
  return size >= 0.06 ? 1 : 0;
}

/** A pointed leaf, bent forwards, with both faces. Its base is the origin. */
function leafShape(width: number, length: number, bend: number) {
  const STEPS = 4;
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

function shape({ shape, size, round, color }: Part): BufferGeometry {
  const [width, height, depth] = size;
  switch (shape) {
    case 'leaf':
      return leafShape(width, height, depth);
    case 'halo':
      return haloShape(width, depth, round, new Color(color));
    case 'cylinder':
      return softCylinder(width / 2, height, round);
    case 'sphere':
      return new IcosahedronGeometry(
        0.5,
        sphereDetail(Math.min(width, height, depth)),
      ).scale(width, height, depth);
    case 'box': {
      const radius = Math.min(round, Math.min(width, height, depth) / 2);
      return radius >= MIN_ROUND
        ? new RoundedBoxGeometry(
            width,
            height,
            depth,
            radius > 0.04 ? 2 : 1,
            radius,
          )
        : new BoxGeometry(width, height, depth);
    }
  }
}

/** Slightly darker towards the floor, which makes furniture look grounded. */
const groundShade = (y: number) =>
  0.78 + 0.22 * Math.min(Math.max(y, 0) / 0.6, 1);

function buildPart(part: Part, grounded: boolean): BufferGeometry {
  const raw = shape(part);
  const geometry = raw.index ? raw.toNonIndexed() : raw;
  const [x, y, z] = part.at;
  geometry.applyMatrix4(
    new Matrix4().compose(
      // Leaves turn around their base, everything else around its middle.
      new Vector3(x, part.shape === 'leaf' ? y : y + part.size[1] / 2, z),
      new Quaternion().setFromEuler(
        new Euler(
          ...(part.tilt ?? [0, 0, 0]),
          part.shape === 'leaf' ? 'YXZ' : 'XYZ',
        ),
      ),
      new Vector3(1, 1, 1),
    ),
  );
  geometry.deleteAttribute('uv');
  geometry.clearGroups();
  if (part.shape === 'halo') return geometry;

  const color = new Color(part.color === ACCENT ? '#ffffff' : part.color);
  const positions = geometry.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    const light =
      part.finish === 'glow' || !grounded ? 1 : groundShade(positions.getY(i));
    colors.push(color.r * light, color.g * light, color.b * light);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** Parts are grouped by how they are drawn. */
export interface AssetGeometry {
  /** Fixed colours. */
  body: BufferGeometry | null;
  /** Takes the colour of each placement. */
  accent: BufferGeometry | null;
  glass: BufferGeometry | null;
  glow: BufferGeometry | null;
  halo: BufferGeometry | null;
}

/** Joins the parts of an asset so that every copy is drawn together. */
export function buildAsset(asset: Asset): AssetGeometry {
  const join = (group: keyof AssetGeometry) => {
    const parts = asset.parts.filter(
      (part) =>
        (part.finish ?? (part.color === ACCENT ? 'accent' : 'body')) === group,
    );
    return parts.length > 0
      ? mergeGeometries(
          parts.map((part) => buildPart(part, asset.footprint !== null)),
        )
      : null;
  };
  return {
    body: join('body'),
    accent: join('accent'),
    glass: join('glass'),
    glow: join('glow'),
    halo: join('halo'),
  };
}
