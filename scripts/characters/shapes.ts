// Smooth shapes described by distance: negative inside, positive outside.
// Shapes can be blended, cut and offset, which gives rounded organic forms.

export type Vec = readonly [x: number, y: number, z: number];
export type Shape = (x: number, y: number, z: number) => number;
export type Point2 = readonly [number, number];

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (value: number, low = 0, high = 1) =>
  Math.min(Math.max(value, low), high);
export const smoothstep = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Union with a rounded transition of about the given size. */
export function blend(a: number, b: number, size: number): number {
  const h = Math.max(size - Math.abs(a - b), 0) / size;
  return Math.min(a, b) - (h * h * size) / 4;
}
/** Intersection with a rounded edge. */
export const crop = (a: number, b: number, size: number) =>
  -blend(-a, -b, size);

export const ellipsoid =
  ([cx, cy, cz]: Vec, [rx, ry, rz]: Vec): Shape =>
  (x, y, z) => {
    const px = (x - cx) / rx;
    const py = (y - cy) / ry;
    const pz = (z - cz) / rz;
    const outer = Math.hypot(px, py, pz);
    const slope = Math.hypot(px / rx, py / ry, pz / rz);
    return slope < 1e-9 ? -Math.min(rx, ry, rz) : (outer * (outer - 1)) / slope;
  };

export const ball =
  ([cx, cy, cz]: Vec, radius: number): Shape =>
  (x, y, z) =>
    Math.hypot(x - cx, y - cy, z - cz) - radius;

/** A rounded stick that may be thicker at one end. */
export function stick(a: Vec, b: Vec, startRadius: number, endRadius: number) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const length2 = dx * dx + dy * dy + dz * dz || 1e-9;
  return (x: number, y: number, z: number) => {
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    const t = clamp((px * dx + py * dy + pz * dz) / length2);
    return (
      Math.hypot(px - dx * t, py - dy * t, pz - dz * t) -
      mix(startRadius, endRadius, t)
    );
  };
}

export const together =
  (size: number, ...shapes: readonly Shape[]): Shape =>
  (x, y, z) => {
    let result = Infinity;
    for (const shape of shapes) {
      const d = shape(x, y, z);
      result = result === Infinity ? d : blend(result, d, size);
    }
    return result;
  };

/** Points along a smooth curve through the given ones. */
export function smoothPath(points: readonly Vec[], steps: number): Vec[] {
  const at = (index: number) => points[clamp(index, 0, points.length - 1)]!;
  const result: Vec[] = [];
  const total = (points.length - 1) * steps;
  for (let i = 0; i <= total; i++) {
    const segment = Math.min(Math.floor(i / steps), points.length - 2);
    const t = i / steps - segment;
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((n) => at(segment + n)) as [
      Vec,
      Vec,
      Vec,
      Vec,
    ];
    const axis = (k: 0 | 1 | 2) =>
      0.5 *
      (2 * p1[k] +
        (p2[k] - p0[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
        (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
    result.push([axis(0), axis(1), axis(2)]);
  }
  return result;
}

/** A strand along a curve, thickest at the given place and thin at the ends. */
export function strand(
  points: readonly Vec[],
  start: number,
  middle: number,
  end: number,
  steps = 4,
): Shape {
  const path = smoothPath(points, steps);
  const radius = (i: number) => {
    const t = i / (path.length - 1);
    return t < 0.5
      ? mix(start, middle, smoothstep(0, 0.5, t))
      : mix(middle, end, smoothstep(0.5, 1, t));
  };
  const parts = path
    .slice(1)
    .map((point, i) => stick(path[i]!, point, radius(i), radius(i + 1)));
  const middlePoint = path[path.length >> 1]!;
  const reach =
    Math.max(
      ...path.map((p) =>
        Math.hypot(
          p[0] - middlePoint[0],
          p[1] - middlePoint[1],
          p[2] - middlePoint[2],
        ),
      ),
    ) + Math.max(start, middle, end);
  return (x, y, z) => {
    // Far away, a rough distance is enough and much faster.
    const rough =
      Math.hypot(x - middlePoint[0], y - middlePoint[1], z - middlePoint[2]) -
      reach;
    if (rough > 0.03) return rough;
    let result = Infinity;
    for (const part of parts) result = Math.min(result, part(x, y, z));
    return result;
  };
}

/** A smooth function through sorted points, constant beyond the ends. */
export function curve(points: readonly Point2[]): (at: number) => number {
  const slope = (i: number) => {
    const a = points[Math.max(i - 1, 0)]!;
    const b = points[Math.min(i + 1, points.length - 1)]!;
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const slopes = points.map((_, i) =>
    i === 0 || i === points.length - 1 ? 0 : slope(i),
  );
  return (at) => {
    if (at <= points[0]![0]) return points[0]![1];
    for (let i = 1; i < points.length; i++) {
      const b = points[i]!;
      if (at > b[0]) continue;
      const a = points[i - 1]!;
      const width = b[0] - a[0];
      const t = (at - a[0]) / width;
      const t2 = t * t;
      const t3 = t2 * t;
      return (
        (2 * t3 - 3 * t2 + 1) * a[1] +
        (t3 - 2 * t2 + t) * width * slopes[i - 1]! +
        (3 * t2 - 2 * t3) * b[1] +
        (t3 - t2) * width * slopes[i]!
      );
    }
    return points.at(-1)![1];
  };
}

/** Height, half width, half depth and forward shift of a cross-section. */
export type Section = readonly [
  y: number,
  halfWidth: number,
  halfDepth: number,
  shift?: number,
];

/** An upright form through rounded cross-sections, without ends. */
export function upright(sections: readonly Section[]): Shape {
  const from = sections[0]![0];
  const to = sections.at(-1)![0];
  const steps = 200;
  const table = ([1, 2, 3] as const).map((k) => {
    const at = curve(sections.map((s) => [s[0], s[k] ?? 0]));
    return Array.from({ length: steps + 1 }, (_, i) =>
      at(mix(from, to, i / steps)),
    );
  });
  const read = (k: number, y: number) => {
    const position = clamp((y - from) / (to - from)) * steps;
    const i = Math.min(Math.floor(position), steps - 1);
    return mix(table[k]![i]!, table[k]![i + 1]!, position - i);
  };
  return (x, y, z) => {
    const width = read(0, y);
    const depth = read(1, y);
    const px = Math.abs(x) / width;
    const pz = Math.abs(z - read(2, y)) / depth;
    // Slightly squarer than an ellipse, like a rib cage.
    const outer = (px ** 2.3 + pz ** 2.3) ** (1 / 2.3);
    return (outer - 1) * Math.min(width, depth);
  };
}

/** Distance to a polygon drawn on the front of the body. */
export function polygon(points: readonly Point2[]) {
  return (x: number, y: number) => {
    let nearest = Infinity;
    let inside = false;
    points.forEach(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length]!;
      const ex = bx - ax;
      const ey = by - ay;
      const t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey));
      nearest = Math.min(nearest, Math.hypot(x - ax - ex * t, y - ay - ey * t));
      if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) inside = !inside;
    });
    return inside ? -nearest : nearest;
  };
}
