import type { Rect } from './layout.ts';
import { distanceToRect, type FloorPoint, type Space } from './space.ts';

/** Metres between neighbouring grid points. */
const CELL = 0.1;
/** Routes keep this distance to obstacles where there is enough space. */
const COMFORT = 0.55;
/** How much longer a way may be to avoid squeezing past something. */
const TIGHT_COST = 3;
/** With this much to spare at both grid points, the way between is free too. */
const GRID_SLACK = 0.01;
/** Allows for the rounding of stored distances. */
const TOLERANCE = 1e-4;
/** How far from the start and the end the grid is entered and left, in cells. */
const REACH = 3;
/** Corners are rounded off from this far away, in metres. */
const ROUNDING = 0.6;
const ROUNDING_POINTS = 6;

/** Grid points ordered by priority, lowest first: a binary heap. */
class Queue {
  readonly #items: number[] = [];
  readonly #priorities: number[] = [];

  get size(): number {
    return this.#items.length;
  }

  push(item: number, priority: number): void {
    const items = this.#items;
    const priorities = this.#priorities;
    let i = items.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (priorities[parent]! <= priority) break;
      items[i] = items[parent]!;
      priorities[i] = priorities[parent]!;
      i = parent;
    }
    items[i] = item;
    priorities[i] = priority;
  }

  /** Must not be called when empty. */
  pop(): number {
    const items = this.#items;
    const priorities = this.#priorities;
    const first = items[0]!;
    const item = items.pop()!;
    const priority = priorities.pop()!;
    const size = items.length;
    if (size === 0) return first;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= size) break;
      if (child + 1 < size && priorities[child + 1]! < priorities[child]!) {
        child += 1;
      }
      if (priorities[child]! >= priority) break;
      items[i] = items[child]!;
      priorities[i] = priorities[child]!;
      i = child;
    }
    items[i] = item;
    priorities[i] = priority;
    return first;
  }
}

export interface Reachable {
  /** Whether somebody can walk to exactly this point. */
  includes(point: FloorPoint): boolean;
  /** Whether somebody can come this close to an area, in metres. */
  touches(area: Rect, distance: number): boolean;
}

/**
 * Finds ways through a space with A* on a grid. The grid only depends on walls
 * and furniture, so it is made once. People are considered in every search.
 */
export class Pathfinder {
  readonly #space: Space;
  readonly #columns: number;
  readonly #rows: number;
  /** Distance from each grid point to walls and furniture, up to COMFORT. */
  readonly #clearance: Float32Array;
  /** The same with people, for the search under way. */
  readonly #current: Float32Array;
  readonly #cost: Float32Array;
  readonly #previous: Int32Array;
  /** Which search last reached a grid point, so nothing needs clearing. */
  readonly #reachedIn: Uint32Array;
  readonly #doneIn: Uint32Array;
  #search = 0;

  constructor(space: Space) {
    this.#space = space;
    this.#columns = Math.floor(space.width / CELL) + 1;
    this.#rows = Math.floor(space.depth / CELL) + 1;
    const size = this.#columns * this.#rows;
    this.#clearance = new Float32Array(size).fill(COMFORT);
    this.#current = new Float32Array(size);
    this.#cost = new Float32Array(size);
    this.#previous = new Int32Array(size);
    this.#reachedIn = new Uint32Array(size);
    this.#doneIn = new Uint32Array(size);
    this.#measure();
  }

  /** Lowers the stored distances around something to at most those to it. */
  #lower(
    stored: Float32Array,
    area: Rect,
    reach: number,
    distanceTo: (point: FloorPoint) => number,
  ): void {
    const right = area.x + area.width + reach;
    const bottom = area.z + area.depth + reach;
    const toColumn = Math.min(Math.floor(right / CELL), this.#columns - 1);
    const toRow = Math.min(Math.floor(bottom / CELL), this.#rows - 1);
    const fromColumn = Math.max(Math.ceil((area.x - reach) / CELL), 0);
    const fromRow = Math.max(Math.ceil((area.z - reach) / CELL), 0);
    for (let row = fromRow; row <= toRow; row++) {
      for (let column = fromColumn; column <= toColumn; column++) {
        const index = row * this.#columns + column;
        const distance = distanceTo({ x: column * CELL, z: row * CELL });
        if (distance < stored[index]!) stored[index] = distance;
      }
    }
  }

  #measure(): void {
    const { areas, margin, width, depth } = this.#space;
    for (const area of areas) {
      this.#lower(this.#clearance, area, COMFORT, (point) =>
        distanceToRect(point, area),
      );
    }
    for (let index = 0; index < this.#clearance.length; index++) {
      const { x, z } = this.#pointAt(index);
      const inside =
        x >= margin &&
        z >= margin &&
        x <= width - margin &&
        z <= depth - margin;
      if (!inside) this.#clearance[index] = 0;
    }
  }

  #pointAt(index: number): FloorPoint {
    return {
      x: (index % this.#columns) * CELL,
      z: Math.floor(index / this.#columns) * CELL,
    };
  }

  /** Whether two neighbouring grid points, both free, have a free way between. */
  #isOpen(
    from: number,
    to: number,
    clearance: Float32Array,
    mover?: string,
  ): boolean {
    return (
      Math.min(clearance[from]!, clearance[to]!) >=
        this.#space.radius + GRID_SLACK ||
      this.#space.isClear(this.#pointAt(from), this.#pointAt(to), mover)
    );
  }

  /**
   * Everywhere a person can walk to from a place, found in one pass. Searching
   * a route to each place would take many times as long.
   */
  reachableFrom(start: FloorPoint): Reachable {
    const clearance = this.#clearance;
    const needed = this.#space.radius - TOLERANCE;
    const reached = new Uint8Array(clearance.length);
    const queue = this.#around(start);
    for (const index of queue) reached[index] = 1;
    while (queue.length > 0) {
      const index = queue.pop()!;
      // The outermost grid points are never free, so neighbours always exist.
      for (const step of [1, -1, this.#columns, -this.#columns]) {
        const next = index + step;
        if (reached[next] || clearance[next]! < needed) continue;
        if (!this.#isOpen(index, next, clearance)) continue;
        reached[next] = 1;
        queue.push(next);
      }
    }
    return {
      includes: (point) =>
        this.#space.isFree(point) &&
        this.#around(point).some((index) => reached[index]),
      touches: (area, distance) => {
        const toColumn = Math.floor((area.x + area.width + distance) / CELL);
        const toRow = Math.floor((area.z + area.depth + distance) / CELL);
        for (
          let row = Math.ceil((area.z - distance) / CELL);
          row <= toRow;
          row++
        ) {
          for (
            let column = Math.ceil((area.x - distance) / CELL);
            column <= toColumn;
            column++
          ) {
            if (!reached[row * this.#columns + column]) continue;
            const point = { x: column * CELL, z: row * CELL };
            if (distanceToRect(point, area) <= distance) return true;
          }
        }
        return false;
      },
    };
  }

  /** The grid points that can be reached directly from a place. */
  #around(place: FloorPoint, mover?: string): number[] {
    const column = Math.round(place.x / CELL);
    const row = Math.round(place.z / CELL);
    const found: number[] = [];
    for (let r = row - REACH; r <= row + REACH; r++) {
      for (let c = column - REACH; c <= column + REACH; c++) {
        if (r < 0 || c < 0 || r >= this.#rows || c >= this.#columns) continue;
        const index = r * this.#columns + c;
        if (this.#space.isClear(place, this.#pointAt(index), mover)) {
          found.push(index);
        }
      }
    }
    return found;
  }

  /**
   * The points to walk through, ending exactly at the destination, or null if
   * there is no way. The mover does not get in their own way.
   */
  findRoute(
    from: FloorPoint,
    to: FloorPoint,
    mover?: string,
  ): readonly FloorPoint[] | null {
    const space = this.#space;
    const start = { x: from.x, z: from.z };
    const end = { x: to.x, z: to.z };
    if (!space.isFree(end, mover)) return null;
    if (space.isClear(start, end, mover, COMFORT)) return [end];
    const found = this.#searchGrid(start, end, mover);
    if (!found) return null;
    return this.#rounded(this.#straightened(found, mover), mover).slice(1);
  }

  /**
   * Points from the start to the end, with the free distance around each. The
   * search begins at the end, so a small closed-off area is ruled out at once.
   */
  #searchGrid(
    start: FloorPoint,
    end: FloorPoint,
    mover?: string,
  ): (FloorPoint & { clearance: number })[] | null {
    const goals = new Set(this.#around(start, mover));
    if (goals.size === 0) return null;
    const { radius } = this.#space;
    const needed = radius - TOLERANCE;
    const clearance = this.#current;
    clearance.set(this.#clearance);
    for (const { x, z } of this.#space.others(mover)) {
      const middle = { x, z, width: 0, depth: 0 };
      this.#lower(clearance, middle, COMFORT + radius, (point) =>
        Math.max(distanceToRect(point, middle) - radius, 0),
      );
    }
    const remaining = (index: number) => {
      const column = index % this.#columns;
      const row = (index - column) / this.#columns;
      return Math.hypot(start.x - column * CELL, start.z - row * CELL);
    };
    const search = ++this.#search;
    const queue = new Queue();
    const reach = (index: number, cost: number, previous: number) => {
      if (this.#reachedIn[index] === search && this.#cost[index]! <= cost) {
        return;
      }
      this.#reachedIn[index] = search;
      this.#cost[index] = cost;
      this.#previous[index] = previous;
      queue.push(index, cost + remaining(index));
    };
    for (const index of this.#around(end, mover)) {
      const { x, z } = this.#pointAt(index);
      reach(index, Math.hypot(x - end.x, z - end.z), -1);
    }
    const columns = this.#columns;
    while (queue.size > 0) {
      const index = queue.pop();
      if (this.#doneIn[index] === search) continue;
      this.#doneIn[index] = search;
      if (goals.has(index)) {
        const points = [{ ...start, clearance: COMFORT }];
        for (let i = index; i !== -1; i = this.#previous[i]!) {
          points.push({ ...this.#pointAt(i), clearance: clearance[i]! });
        }
        points.push({ ...end, clearance: COMFORT });
        return points;
      }
      // The outermost grid points are never free, so neighbours always exist.
      const isFree = (step: number) => clearance[index + step]! >= needed;
      const go = (step: number, length: number) => {
        const next = index + step;
        if (this.#doneIn[next] === search) return;
        if (!this.#isOpen(index, next, clearance, mover)) return;
        const tight = 1 - Math.min(clearance[next]! / COMFORT, 1);
        const cost = length * (1 + TIGHT_COST * tight);
        reach(next, this.#cost[index]! + cost, index);
      };
      const east = isFree(1);
      const west = isFree(-1);
      const south = isFree(columns);
      const north = isFree(-columns);
      if (east) go(1, CELL);
      if (west) go(-1, CELL);
      if (south) go(columns, CELL);
      if (north) go(-columns, CELL);
      // Diagonally only if both sides are free, so no corner is cut.
      const across = CELL * Math.SQRT2;
      if (south && east && isFree(columns + 1)) go(columns + 1, across);
      if (south && west && isFree(columns - 1)) go(columns - 1, across);
      if (north && east && isFree(1 - columns)) go(1 - columns, across);
      if (north && west && isFree(-columns - 1)) go(-columns - 1, across);
    }
    return null;
  }

  /** Leaves out points, but never passes closer to anything than before. */
  #straightened(
    points: readonly (FloorPoint & { clearance: number })[],
    mover?: string,
  ): FloorPoint[] {
    const kept: FloorPoint[] = [points[0]!];
    let anchor = 0;
    let tightest = COMFORT;
    for (let i = 1; i < points.length - 1; i++) {
      tightest = Math.min(tightest, points[i]!.clearance);
      const distance = Math.max(
        Math.min(tightest, points[i + 1]!.clearance) - 0.02,
        this.#space.radius,
      );
      const [a, b] = [points[anchor]!, points[i + 1]!];
      if (this.#space.isClear(a, b, mover, distance)) continue;
      kept.push(points[i]!);
      anchor = i;
      tightest = COMFORT;
    }
    kept.push(points.at(-1)!);
    return kept.map(({ x, z }) => ({ x, z }));
  }

  /** Replaces sharp corners by curves that touch nothing either. */
  #rounded(points: readonly FloorPoint[], mover?: string): FloorPoint[] {
    const result: FloorPoint[] = [points[0]!];
    for (let i = 1; i < points.length - 1; i++) {
      const corner = points[i]!;
      const towards = (other: FloorPoint, distance: number): FloorPoint => {
        const length = Math.hypot(other.x - corner.x, other.z - corner.z);
        const part = Math.min(distance / length, 0.5);
        return {
          x: corner.x + (other.x - corner.x) * part,
          z: corner.z + (other.z - corner.z) * part,
        };
      };
      let curve = [corner];
      for (let size = ROUNDING; size > 0.1; size /= 2) {
        const a = towards(points[i - 1]!, size);
        const b = towards(points[i + 1]!, size);
        const candidate = Array.from({ length: ROUNDING_POINTS }, (_, n) => {
          const t = n / (ROUNDING_POINTS - 1);
          const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
          return {
            x: p * a.x + q * corner.x + r * b.x,
            z: p * a.z + q * corner.z + r * b.z,
          };
        });
        const isClear = candidate.every(
          (point, n) =>
            n === 0 || this.#space.isClear(candidate[n - 1]!, point, mover),
        );
        if (isClear) {
          curve = candidate;
          break;
        }
      }
      result.push(...curve);
    }
    result.push(points.at(-1)!);
    return result;
  }
}
