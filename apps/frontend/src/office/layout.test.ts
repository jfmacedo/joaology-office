import { describe, expect, it } from 'vitest';
import {
  CENTRAL_WALKWAY,
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  ROOMS,
  ROUTES,
  type Rect,
} from './layout.ts';
import { WALLS, WALL_THICKNESS, buildRuns, footprint } from './walls.ts';

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.z < b.z + b.depth &&
  b.z < a.z + a.depth;
const contains = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x &&
  inner.z >= outer.z &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.z + inner.depth <= outer.z + outer.depth;
const office = { x: 0, z: 0, width: OFFICE_WIDTH, depth: OFFICE_DEPTH };
const walls = buildRuns(ROOMS.filter((room) => room.enclosed));
const blocked = WALLS.map((run) => footprint(run));

describe('approved floor plan', () => {
  // Copied from the owner's 2D plan: position, size and entrance centres.
  it.each([
    ['meetings', 0, 0, 10, 7, [5]],
    ['ceo-office', 10, 0, 9, 7, [14.5]],
    ['finance', 19, 0, 7, 7, [22.5]],
    ['cybersecurity', 26, 0, 7, 7, [29.5]],
    ['ai-core', 33, 0, 6, 7, [36]],
    ['languages', 0, 9, 8, 6.5, [4]],
    ['operations', 8, 9, 6, 6.5, [11]],
    ['development', 18, 9, 10.5, 6.5, [23.25]],
    ['research', 28.5, 9, 10.5, 6.5, [33.75]],
    ['education', 0, 15.5, 14, 6.5, [7]],
    ['lounge-games', 18, 15.5, 14, 6.5, [25]],
    ['innovation-lab', 32, 15.5, 7, 6.5, [35.5]],
    ['cafe', 0, 24, 10, 7, [5]],
    ['reception', 10, 24, 15, 7, [17.5, 16]],
    ['collaboration', 25, 24, 14, 7, [32]],
  ])('keeps %s unchanged', (id, x, z, width, depth, entrances) => {
    const room = ROOMS.find((candidate) => candidate.id === id);
    expect(room).toMatchObject({ x, z, width, depth });
    expect(room?.entrances.map((entrance) => entrance.x)).toEqual(entrances);
  });

  it('has 15 rooms with unique IDs in a 39 x 31 m office', () => {
    expect([OFFICE_WIDTH, OFFICE_DEPTH]).toEqual([39, 31]);
    expect(new Set(ROOMS.map((room) => room.id)).size).toBe(15);
    expect(ROOMS).toHaveLength(15);
  });

  it('gives seven agents one department each, plus the CEO office', () => {
    const occupants = (kind: string) =>
      ROOMS.filter((room) => room.kind === kind).map((room) => [
        room.id,
        room.occupant,
      ]);
    expect(Object.fromEntries(occupants('department'))).toEqual({
      finance: 'Martin',
      cybersecurity: 'Alex',
      languages: 'Charlotte',
      operations: 'Sophie',
      development: 'Daniel',
      research: 'Paul',
      education: 'Julia',
    });
    expect(occupants('ceo')).toEqual([['ceo-office', 'CEO (you)']]);
  });

  it('keeps rooms inside the office without overlaps', () => {
    ROOMS.forEach((room, index) => {
      expect(contains(office, room)).toBe(true);
      for (const other of ROOMS.slice(index + 1)) {
        expect(overlaps(room, other), `${room.id} / ${other.id}`).toBe(false);
      }
    });
  });

  it('fits four separate workstations in Research and Development', () => {
    for (const id of ['research', 'development']) {
      const room = ROOMS.find((candidate) => candidate.id === id)!;
      const areas = room.workstations ?? [];
      expect(areas).toHaveLength(4);
      areas.forEach((area, index) => {
        expect(contains(room, area)).toBe(true);
        expect(blocked.some((wall) => overlaps(wall, area))).toBe(false);
        for (const other of areas.slice(index + 1)) {
          expect(overlaps(area, other)).toBe(false);
        }
        // The door's full width stays clear through the room.
        const { x, width } = room.entrances[0]!;
        const aisle = { ...room, x: x - width / 2, width };
        expect(overlaps(aisle, area)).toBe(false);
      });
    }
  });
});

describe('walls and circulation', () => {
  it('builds shared walls once', () => {
    walls.forEach((run, index) => {
      for (const other of walls.slice(index + 1)) {
        const same = run.axis === other.axis && run.at === other.at;
        expect(same && run.from < other.to && other.from < run.to).toBe(false);
      }
    });
  });

  it('leaves every enclosed entrance open and closes the rest', () => {
    const length = walls.reduce((sum, run) => sum + run.to - run.from, 0);
    // Added up by hand from the plan: horizontal walls, then vertical ones.
    const north = 39 * 2 + 7 * 6;
    const west = 14 * 3 + 6.5 * 5;
    const east = 21 + 21 + 14 + 6.5 * 5;
    expect(length).toBeCloseTo(north + west + east - 11 * 2);
  });

  it('keeps marked routes and the walkway clear of walls', () => {
    for (const { from, to } of ROUTES) {
      const area = {
        x: Math.min(from[0], to[0]) - 0.4,
        z: Math.min(from[1], to[1]),
        width: Math.abs(to[0] - from[0]) + 0.8,
        depth: Math.abs(to[1] - from[1]),
      };
      expect(blocked.some((wall) => overlaps(wall, area))).toBe(false);
    }
    const inner = {
      ...CENTRAL_WALKWAY,
      z: CENTRAL_WALKWAY.z + WALL_THICKNESS,
      depth: CENTRAL_WALKWAY.depth - WALL_THICKNESS,
    };
    expect(blocked.some((wall) => overlaps(wall, inner))).toBe(false);
  });

  it('lets a person walk from the main entrance to every room', () => {
    const step = 0.25;
    const radius = 0.35;
    const free = (x: number, z: number) => {
      const body = {
        x: x - radius,
        z: z - radius,
        width: radius * 2,
        depth: radius * 2,
      };
      return (
        contains(office, body) && !blocked.some((wall) => overlaps(wall, body))
      );
    };
    const seen = new Set<string>();
    const queue: [number, number][] = [[16, 30.5]];
    while (queue.length > 0) {
      const [x, z] = queue.pop()!;
      const key = `${x},${z}`;
      if (seen.has(key) || !free(x, z)) continue;
      seen.add(key);
      queue.push([x + step, z], [x - step, z], [x, z + step], [x, z - step]);
    }
    for (const room of ROOMS) {
      const x = Math.round((room.x + room.width / 2) / step) * step;
      const z = Math.round((room.z + room.depth / 2) / step) * step;
      expect(seen.has(`${x},${z}`), room.id).toBe(true);
    }
  });
});
