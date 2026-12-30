// Turns shapes into triangles, simplifies them and shades them.

import { clamp, type Shape, type Vec } from './shapes.ts';

export interface Mesh {
  /** Three numbers per corner. */
  positions: number[];
  /** Three corners per triangle. */
  triangles: number[];
}

export type Bounds = readonly [min: Vec, max: Vec];

export function gradient(shape: Shape, p: Vec, step = 0.0015): Vec {
  const [x, y, z] = p;
  const g: Vec = [
    shape(x + step, y, z) - shape(x - step, y, z),
    shape(x, y + step, z) - shape(x, y - step, z),
    shape(x, y, z + step) - shape(x, y, z - step),
  ];
  const length = Math.hypot(...g) || 1;
  return [g[0] / length, g[1] / length, g[2] / length];
}

/** Meshes the surface of a shape on a regular grid ("surface nets"). */
export function polygonise(shape: Shape, [min, max]: Bounds, cell: number) {
  const size = [0, 1, 2].map(
    (k) => Math.ceil((max[k]! - min[k]!) / cell) + 1,
  ) as [number, number, number];
  const [nx, ny, nz] = size;
  const index = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const values = new Float32Array(nx * ny * nz);
  let clipped = false;
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        // Meshes are only closed if the outermost layer is empty.
        const edge =
          i * j * k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1;
        const value = shape(
          min[0] + i * cell,
          min[1] + j * cell,
          min[2] + k * cell,
        );
        if (edge && value < 0) clipped = true;
        values[index(i, j, k)] = value;
      }
  if (clipped) throw new Error('The shape reaches the edge of its bounds');
  const corner = new Int32Array(values.length).fill(-1);
  const mesh: Mesh = { positions: [], triangles: [] };
  const EDGES = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((a) =>
    [1, 2, 4].filter((bit) => !(a & bit)).map((bit) => [a, a | bit] as const),
  );
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const at = (n: number) =>
          values[index(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2))]!;
        let count = 0;
        const sum = [0, 0, 0];
        for (const [a, b] of EDGES) {
          const va = at(a);
          const vb = at(b);
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          for (let axis = 0; axis < 3; axis++) {
            const from = (a >> axis) & 1;
            sum[axis]! += from + (((b >> axis) & 1) - from) * t;
          }
          count++;
        }
        if (count === 0) continue;
        const p: Vec = [
          min[0] + (i + sum[0]! / count) * cell,
          min[1] + (j + sum[1]! / count) * cell,
          min[2] + (k + sum[2]! / count) * cell,
        ];
        const pull = clamp(shape(...p), -cell / 3, cell / 3);
        const n = gradient(shape, p);
        corner[index(i, j, k)] = mesh.positions.length / 3;
        mesh.positions.push(
          p[0] - n[0] * pull,
          p[1] - n[1] * pull,
          p[2] - n[2] * pull,
        );
      }
  // Every grid line that crosses the surface gives one square.
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const inside = values[index(i, j, k)]! < 0;
        const square = (other: number, a: number, b: number, c: number) => {
          if (values[other]! < 0 === inside) return;
          const d = index(i, j, k);
          const [p, q, r, s] = [a, b, c, d].map((n) => corner[n]!) as [
            number,
            number,
            number,
            number,
          ];
          mesh.triangles.push(
            ...(inside ? [p, q, r, p, r, s] : [r, q, p, s, r, p]),
          );
        };
        square(
          index(i + 1, j, k),
          index(i, j - 1, k),
          index(i, j - 1, k - 1),
          index(i, j, k - 1),
        );
        square(
          index(i, j + 1, k),
          index(i, j, k - 1),
          index(i - 1, j, k - 1),
          index(i - 1, j, k),
        );
        square(
          index(i, j, k + 1),
          index(i - 1, j, k),
          index(i - 1, j - 1, k),
          index(i, j - 1, k),
        );
      }
  return mesh;
}

/** Smallest first. */
class Heap {
  private readonly items: (readonly [number, number, number, number])[] = [];
  push(item: readonly [cost: number, a: number, b: number, stamp: number]) {
    const { items } = this;
    let i = items.push(item) - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent]![0] <= item[0]) break;
      items[i] = items[parent]!;
      i = parent;
    }
    items[i] = item;
  }
  pop() {
    const { items } = this;
    const first = items[0];
    const last = items.pop();
    if (!first || !last || items.length === 0) return first;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= items.length) break;
      if (child + 1 < items.length && items[child + 1]![0] < items[child]![0])
        child++;
      if (items[child]![0] >= last[0]) break;
      items[i] = items[child]!;
      i = child;
    }
    items[i] = last;
    return first;
  }
}

/** Removes the edges that matter least to the form (quadric error metrics). */
export function simplify(mesh: Mesh, target: number): Mesh {
  const points = Float64Array.from(mesh.positions);
  const faces = mesh.triangles.slice();
  const count = points.length / 3;
  const quadrics = new Float64Array(count * 10);
  const around: Set<number>[] = Array.from({ length: count }, () => new Set());
  const stamps = new Int32Array(count);
  const read = (v: number): Vec => [
    points[v * 3]!,
    points[v * 3 + 1]!,
    points[v * 3 + 2]!,
  ];
  const normal = (a: Vec, b: Vec, c: Vec): Vec => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    return [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
  };
  let alive = faces.length / 3;
  for (let f = 0; f < faces.length; f += 3) {
    const ids = [faces[f]!, faces[f + 1]!, faces[f + 2]!] as const;
    const a = read(ids[0]);
    const n = normal(a, read(ids[1]), read(ids[2]));
    const area = Math.hypot(...n);
    for (const id of ids) around[id]!.add(f);
    if (area < 1e-14) continue;
    const [x, y, z] = [n[0] / area, n[1] / area, n[2] / area];
    const d = -(x * a[0] + y * a[1] + z * a[2]);
    const plane = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z];
    plane.push(z * d, d * d);
    for (const id of ids)
      plane.forEach((value, i) => (quadrics[id * 10 + i]! += value * area));
  }
  const best = (a: number, b: number) => {
    const q = Array.from(
      { length: 10 },
      (_, i) => quadrics[a * 10 + i]! + quadrics[b * 10 + i]!,
    ) as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const cost = ([x, y, z]: Vec) =>
      q[0] * x * x +
      2 * q[1] * x * y +
      2 * q[2] * x * z +
      2 * q[3] * x +
      q[4] * y * y +
      2 * q[5] * y * z +
      2 * q[6] * y +
      q[7] * z * z +
      2 * q[8] * z +
      q[9];
    const pa = read(a);
    const pb = read(b);
    const middle: Vec = [
      (pa[0] + pb[0]) / 2,
      (pa[1] + pb[1]) / 2,
      (pa[2] + pb[2]) / 2,
    ];
    const options = [middle, pa, pb];
    const c0 = q[4] * q[7] - q[5] * q[5];
    const c1 = q[2] * q[5] - q[1] * q[7];
    const c2 = q[1] * q[5] - q[2] * q[4];
    const det = q[0] * c0 + q[1] * c1 + q[2] * c2;
    const trace = q[0] + q[4] + q[7];
    const length = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
    if (det > 1e-4 * trace ** 3) {
      const c4 = q[0] * q[7] - q[2] * q[2];
      const c5 = q[1] * q[2] - q[0] * q[5];
      const c8 = q[0] * q[4] - q[1] * q[1];
      const p: Vec = [
        -(c0 * q[3] + c1 * q[6] + c2 * q[8]) / det,
        -(c1 * q[3] + c4 * q[6] + c5 * q[8]) / det,
        -(c2 * q[3] + c5 * q[6] + c8 * q[8]) / det,
      ];
      const away = Math.hypot(
        p[0] - middle[0],
        p[1] - middle[1],
        p[2] - middle[2],
      );
      if (away < length) options.unshift(p);
    }
    let point = options[0]!;
    let lowest = Infinity;
    for (const option of options) {
      const value = cost(option);
      if (value < lowest - 1e-15) [lowest, point] = [value, option];
    }
    // Prefers short edges, so flat areas keep even triangles.
    return { point, cost: Math.max(lowest, 0) + 1e-7 * length * length };
  };
  const heap = new Heap();
  const offer = (a: number, b: number) => {
    heap.push([best(a, b).cost, a, b, stamps[a]! + stamps[b]!]);
  };
  const neighbours = (v: number) => {
    const found = new Set<number>();
    for (const f of around[v]!)
      for (let n = 0; n < 3; n++)
        if (faces[f + n] !== v) found.add(faces[f + n]!);
    return found;
  };
  for (let v = 0; v < count; v++)
    for (const other of neighbours(v)) if (other > v) offer(v, other);

  while (alive > target) {
    const next = heap.pop();
    if (!next) break;
    const [, a, b, stamp] = next;
    if (stamps[a]! < 0 || stamps[b]! < 0) continue;
    if (stamps[a]! + stamps[b]! !== stamp) continue;
    const nearA = neighbours(a);
    const nearB = neighbours(b);
    if (!nearA.has(b)) continue;
    const shared = [...nearA].filter((v) => nearB.has(v));
    if (shared.length !== 2) continue;
    const { point } = best(a, b);
    const flips = [a, b].some((moved) =>
      [...around[moved]!].some((f) => {
        const ids = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
        if (ids.includes(a) && ids.includes(b)) return false;
        const old = ids.map(read) as [Vec, Vec, Vec];
        const moving = ids.map((id) => (id === moved ? point : read(id))) as [
          Vec,
          Vec,
          Vec,
        ];
        const n = normal(...old);
        const m = normal(...moving);
        const dot = n[0] * m[0] + n[1] * m[1] + n[2] * m[2];
        return dot < 0.25 * Math.hypot(...n) * Math.hypot(...m);
      }),
    );
    if (flips) continue;
    points.set(point, a * 3);
    for (let i = 0; i < 10; i++) quadrics[a * 10 + i]! += quadrics[b * 10 + i]!;
    for (const f of around[b]!) {
      const ids = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
      if (ids.includes(a)) {
        for (const id of ids) if (id !== b) around[id]!.delete(f);
        alive--;
      } else {
        faces[f + ids.indexOf(b)] = a;
        around[a]!.add(f);
      }
    }
    around[b]!.clear();
    stamps[b] = -1;
    stamps[a]! += 1;
    // Other corners keep their stamp; their edges to a are offered again.
    for (const other of neighbours(a)) offer(a, other);
  }
  const live = new Set<number>();
  for (const list of around) for (const f of list) live.add(f);
  return compact({
    positions: Array.from(points),
    triangles: [...live]
      .sort((a, b) => a - b)
      .flatMap((f) => faces.slice(f, f + 3)),
  });
}

/** Leaves out corners that no triangle uses. */
export function compact({ positions, triangles }: Mesh): Mesh {
  const moved = new Map<number, number>();
  const kept: number[] = [];
  const renumbered = triangles.map((id) => {
    let next = moved.get(id);
    if (next === undefined) {
      next = moved.size;
      moved.set(id, next);
      kept.push(...positions.slice(id * 3, id * 3 + 3));
    }
    return next;
  });
  return { positions: kept, triangles: renumbered };
}
