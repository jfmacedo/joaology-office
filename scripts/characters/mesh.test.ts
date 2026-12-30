import { describe, expect, it } from 'vitest';
import { polygonise, simplify, type Mesh } from './mesh.ts';
import { ball, ellipsoid, together } from './shapes.ts';

const shape = together(
  0.03,
  ellipsoid([0, 0, 0], [0.1, 0.12, 0.11]),
  ball([0, 0, 0.11], 0.02),
);
const bounds = [
  [-0.15, -0.15, -0.15],
  [0.15, 0.15, 0.15],
] as const;
const corner = (mesh: Mesh, id: number) =>
  mesh.positions.slice(id * 3, id * 3 + 3) as [number, number, number];

describe('sculpting', () => {
  const mesh = simplify(polygonise(shape, bounds, 0.01), 600);

  it('keeps the wanted number of triangles in a closed surface', () => {
    const { triangles } = mesh;
    expect(triangles.length / 3).toBeLessThanOrEqual(600);
    expect(triangles.length / 3).toBeGreaterThan(590);
    const edges = new Map<string, number>();
    triangles.forEach((from, i) => {
      const to = triangles[i % 3 === 2 ? i - 2 : i + 1]!;
      edges.set(`${from}-${to}`, (edges.get(`${from}-${to}`) ?? 0) + 1);
    });
    for (const [edge, uses] of edges) {
      expect(uses).toBe(1);
      expect(edges.has(edge.split('-').reverse().join('-'))).toBe(true);
    }
  });

  it('stays on the shape and faces outwards', () => {
    let volume = 0;
    for (let i = 0; i < mesh.triangles.length; i += 3) {
      const a = corner(mesh, mesh.triangles[i]!);
      const b = corner(mesh, mesh.triangles[i + 1]!);
      const c = corner(mesh, mesh.triangles[i + 2]!);
      const middle = [0, 1, 2].map((k) => (a[k]! + b[k]! + c[k]!) / 3);
      expect(Math.abs(shape(middle[0]!, middle[1]!, middle[2]!))).toBeLessThan(
        0.004,
      );
      volume +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) +
          a[1] * (b[2] * c[0] - b[0] * c[2]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
    }
    // An ellipsoid of this size, plus a small bump.
    expect(volume).toBeGreaterThan(0.0053);
    expect(volume).toBeLessThan(0.0058);
  });

  it('refuses shapes that do not fit their bounds', () => {
    expect(() => polygonise(ball([0.1, 0, 0], 0.1), bounds, 0.01)).toThrow(
      'edge of its bounds',
    );
  });
});
