// What can be walked on, and moving within it. Kept free of Three.js, the
// camera and the drawing, so hidden or lowered walls still block the way.

import type { Rect } from '../layout.ts';

/** A position on the floor, in office coordinates. */
export interface FloorPoint {
  x: number;
  z: number;
}

/** Distances this much too short, in metres, are only rounding differences. */
const TOLERANCE = 1e-4;
/**
 * Movement is checked at least this often, in metres. It is far less than a
 * body and a wall are thick, so nothing can be jumped over.
 */
const CHECK_EVERY = 0.05;
/** Areas are looked up by square tiles of this size, in metres. */
const TILE = 1;
/** Enough to settle in a corner between several obstacles. */
const PUSHES = 6;

/** Between a point and an area. Zero inside it. */
export function distanceToRect({ x, z }: FloorPoint, area: Rect): number {
  const dx = Math.max(area.x - x, 0, x - area.x - area.width);
  const dz = Math.max(area.z - z, 0, z - area.z - area.depth);
  return Math.hypot(dx, dz);
}

/** Between a point and the straight line from a to b. */
export function distanceToLine(
  { x, z }: FloorPoint,
  a: FloorPoint,
  b: FloorPoint,
): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = dx * dx + dz * dz;
  const along = length && ((x - a.x) * dx + (z - a.z) * dz) / length;
  const part = Math.min(Math.max(along, 0), 1);
  return Math.hypot(a.x + dx * part - x, a.z + dz * part - z);
}

/** Whether the straight line from a to b enters an area. */
function crosses(a: FloorPoint, b: FloorPoint, area: Rect): boolean {
  let from = 0;
  let to = 1;
  for (const [start, step, low, high] of [
    [a.x, b.x - a.x, area.x, area.x + area.width],
    [a.z, b.z - a.z, area.z, area.z + area.depth],
  ] as const) {
    if (step === 0) {
      if (start < low || start > high) return false;
      continue;
    }
    const first = (low - start) / step;
    const second = (high - start) / step;
    from = Math.max(from, Math.min(first, second));
    to = Math.min(to, Math.max(first, second));
  }
  return from <= to;
}

export interface SpaceOptions {
  width: number;
  depth: number;
  /** Nobody's middle comes closer than this to the edge of the floor. */
  margin: number;
  /** The radius of everyone's body. */
  radius: number;
  /** Floor taken by walls and furniture. */
  areas: readonly Rect[];
}

/** The floor with everything that stands on it, including people. */
export class Space {
  readonly width: number;
  readonly depth: number;
  readonly margin: number;
  readonly radius: number;
  readonly areas: readonly Rect[];
  readonly #columns: number;
  /** The areas touching each tile. */
  readonly #tiles: Rect[][];
  readonly #people = new Map<string, FloorPoint>();
  #revision = 0;

  constructor({ width, depth, margin, radius, areas }: SpaceOptions) {
    this.width = width;
    this.depth = depth;
    this.margin = margin;
    this.radius = radius;
    this.areas = areas;
    this.#columns = Math.ceil(width / TILE);
    this.#tiles = Array.from(
      { length: this.#columns * Math.ceil(depth / TILE) },
      () => [],
    );
    for (const area of areas) {
      const { x, z } = area;
      this.#eachTile(x, z, x + area.width, z + area.depth, (tile) => {
        tile.push(area);
        return true;
      });
    }
  }

  /** Visits the tiles between two corners, for as long as the visitor agrees. */
  #eachTile(
    west: number,
    north: number,
    east: number,
    south: number,
    visit: (tile: Rect[]) => boolean,
  ): boolean {
    const rows = this.#tiles.length / this.#columns;
    const toRow = Math.min(Math.floor(south / TILE), rows - 1);
    const toColumn = Math.min(Math.floor(east / TILE), this.#columns - 1);
    for (let r = Math.max(Math.floor(north / TILE), 0); r <= toRow; r++) {
      for (let c = Math.max(Math.floor(west / TILE), 0); c <= toColumn; c++) {
        if (!visit(this.#tiles[r * this.#columns + c]!)) return false;
      }
    }
    return true;
  }

  /** Changes whenever someone comes, goes or moves, so routes can be checked. */
  get revision(): number {
    return this.#revision;
  }

  /** Puts someone on the floor, or moves them. */
  setPerson(id: string, { x, z }: FloorPoint): void {
    this.#people.set(id, { x, z });
    this.#revision += 1;
  }

  removePerson(id: string): void {
    if (this.#people.delete(id)) this.#revision += 1;
  }

  /** Where everybody is, except the one who is moving. */
  others(mover?: string): FloorPoint[] {
    return [...this.#people].flatMap(([id, at]) => (id === mover ? [] : [at]));
  }

  #isInside({ x, z }: FloorPoint): boolean {
    const { margin, width, depth } = this;
    return (
      x >= margin - TOLERANCE &&
      z >= margin - TOLERANCE &&
      x <= width - margin + TOLERANCE &&
      z <= depth - margin + TOLERANCE
    );
  }

  /** Whether someone can stand here without touching anything. */
  isFree(point: FloorPoint, mover?: string): boolean {
    return this.isClear(point, point, mover);
  }

  /**
   * Whether someone can walk straight from a to b, keeping a distance to
   * everything. The distance is at least the radius of the body.
   */
  isClear(
    a: FloorPoint,
    b: FloorPoint,
    mover?: string,
    distance = this.radius,
  ): boolean {
    if (!this.#isInside(a) || !this.#isInside(b)) return false;
    const needed = distance - TOLERANCE;
    const west = Math.min(a.x, b.x) - needed;
    const east = Math.max(a.x, b.x) + needed;
    const north = Math.min(a.z, b.z) - needed;
    const south = Math.max(a.z, b.z) + needed;
    const isBeside = (area: Rect) => {
      const { x, z, width, depth } = area;
      const right = x + width;
      const bottom = z + depth;
      return (
        x > east ||
        right < west ||
        z > south ||
        bottom < north ||
        !(
          crosses(a, b, area) ||
          distanceToRect(a, area) < needed ||
          distanceToRect(b, area) < needed ||
          distanceToLine({ x, z }, a, b) < needed ||
          distanceToLine({ x: right, z }, a, b) < needed ||
          distanceToLine({ x, z: bottom }, a, b) < needed ||
          distanceToLine({ x: right, z: bottom }, a, b) < needed
        )
      );
    };
    const areasClear = this.#eachTile(west, north, east, south, (tile) =>
      tile.every(isBeside),
    );
    if (!areasClear) return false;
    for (const [id, person] of this.#people) {
      if (id === mover) continue;
      if (distanceToLine(person, a, b) < needed + this.radius) return false;
    }
    return true;
  }

  /** The nearest place that touches nothing, for someone who just touches. */
  #pushOut(point: FloorPoint, others: readonly FloorPoint[]): FloorPoint {
    const { margin, radius } = this;
    let { x, z } = point;
    for (let i = 0; i < PUSHES; i++) {
      let pushed = false;
      const push = (nearX: number, nearZ: number, needed: number) => {
        const distance = Math.hypot(x - nearX, z - nearZ);
        if (distance === 0 || distance >= needed) return;
        x = nearX + ((x - nearX) / distance) * needed;
        z = nearZ + ((z - nearZ) / distance) * needed;
        pushed = true;
      };
      this.#eachTile(x - radius, z - radius, x + radius, z + radius, (tile) => {
        for (const area of tile) {
          push(
            Math.min(Math.max(x, area.x), area.x + area.width),
            Math.min(Math.max(z, area.z), area.z + area.depth),
            radius,
          );
        }
        return true;
      });
      for (const other of others) push(other.x, other.z, 2 * radius);
      x = Math.min(Math.max(x, margin), this.width - margin);
      z = Math.min(Math.max(z, margin), this.depth - margin);
      if (!pushed) break;
    }
    return { x, z };
  }

  /**
   * Moves as far as possible, sliding along whatever is in the way. Long
   * movements, as with few frames per second, are split into short ones.
   */
  slide(from: FloorPoint, dx: number, dz: number, mover?: string): FloorPoint {
    const steps = Math.ceil(Math.hypot(dx, dz) / CHECK_EVERY);
    const others = this.others(mover);
    let at: FloorPoint = { x: from.x, z: from.z };
    for (let i = 0; i < steps; i++) {
      const next = this.#pushOut(
        { x: at.x + dx / steps, z: at.z + dz / steps },
        others,
      );
      // In a corner too narrow to settle in.
      if (!this.isFree(next, mover)) break;
      at = next;
    }
    return at;
  }
}
