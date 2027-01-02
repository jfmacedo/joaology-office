import { BODY_RADIUS, EDGE_MARGIN } from '@office/shared/office/floor.ts';
import { describe, expect, it } from 'vitest';
import {
  placedFootprint,
  PLACEMENTS,
} from '@office/shared/office/placements.ts';
import {
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  ROOMS,
  type Entrance,
} from '@office/shared/office/layout.ts';
import {
  followRoute,
  walk,
  WALK_SPEED,
  type Point,
  type Walker,
} from '../movement.ts';
import { AVATARS } from '../people/avatars.ts';
import {
  canStandAt,
  isRouteClear,
  moveInOffice,
  OFFICE_SPACE,
  planRoute,
} from '../walkable.ts';
import {
  buildDoorways,
  footprint,
  WALLS,
  type WallRun,
} from '@office/shared/office/walls.ts';
import { Pathfinder } from '@office/shared/office/pathfinder.ts';
import { distanceToRect, Space } from '@office/shared/office/space.ts';
import { NAVIGATION_TARGETS } from '@office/shared/office/targets.ts';

const NORTH = { x: 0, z: -1 };
const FORWARD = { right: 0, forward: 1 };
const CEO = AVATARS.find(({ controlledByOwner }) => controlledByOwner)!;
const EMPLOYEES = AVATARS.filter((avatar) => avatar !== CEO);

const at = ({ x, z }: Point): Walker => ({ x, z, heading: 0, facing: 0 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const viewTowards = (from: Point, to: Point) => ({
  x: to.x - from.x,
  z: to.z - from.z,
});
const AREAS = [
  ...WALLS.map((run) => footprint(run)),
  ...PLACEMENTS.flatMap((item) => placedFootprint(item) ?? []),
];

/** Independent of the code being tested. */
function expectTouchesNothing(point: Point, note: string, mover?: string) {
  const nearest = Math.min(...AREAS.map((area) => distanceToRect(point, area)));
  expect(nearest, note).toBeGreaterThan(BODY_RADIUS - 0.001);
  for (const { personId, place } of EMPLOYEES) {
    if (personId === mover) continue;
    expect(distance(place, point), note).toBeGreaterThan(
      2 * BODY_RADIUS - 0.001,
    );
  }
}

/** Walks a route as the app does, and returns every place on the way. */
function follow(from: Point, route: readonly Point[], fps = 30): Point[] {
  let walker = at(from);
  let left = route;
  const places: Point[] = [from];
  while (left.length > 0 && places.length < 10_000) {
    ({ walker, route: left } = followRoute(walker, left, 1 / fps));
    places.push(walker);
  }
  return places;
}

/** Just in front of a wall, on either side, if there is free floor. */
function besideWall(run: WallRun): { from: Point; towards: Point }[] {
  const found: { from: Point; towards: Point }[] = [];
  for (const side of [-1, 1]) {
    for (let along = run.from + 0.5; along < run.to - 0.4; along += 0.5) {
      const place = (away: number): Point =>
        run.axis === 'x'
          ? { x: along, z: run.at + side * away }
          : { x: run.at + side * away, z: along };
      const from = place(0.7);
      if (!canStandAt(from)) continue;
      found.push({ from, towards: place(0) });
      break;
    }
  }
  return found;
}

describe('collisions with walls', () => {
  it.each(['solid', 'glass', 'window'] as const)(
    'stops at every %s wall, even with four frames per second',
    (kind) => {
      let tested = 0;
      for (const run of WALLS.filter((wall) => wall.kind === kind)) {
        for (const { from, towards } of besideWall(run)) {
          for (const fps of [4, 60]) {
            let walker = at(from);
            const view = viewTowards(from, towards);
            for (let i = 0; i < fps * 2; i++) {
              walker = walk(walker, FORWARD, view, 1 / fps, moveInOffice);
              expectTouchesNothing(walker, `${kind} ${run.axis}${run.at}`);
            }
            // Still on the same side, and as close as the body allows.
            const offset = run.axis === 'x' ? 'z' : 'x';
            const before = Math.sign(from[offset] - run.at);
            expect(Math.sign(walker[offset] - run.at)).toBe(before);
            const gap = run.exterior ? EDGE_MARGIN : BODY_RADIUS + 0.06;
            expect(Math.abs(walker[offset] - run.at)).toBeLessThan(0.7);
            expect(Math.abs(walker[offset] - run.at)).toBeGreaterThanOrEqual(
              gap - 0.001,
            );
          }
          tested += 1;
        }
      }
      expect(tested).toBeGreaterThan(5);
    },
  );

  it('slides along a wall at the speed left in that direction', () => {
    // In the north corridor, pushing diagonally against a front.
    let walker = at({ x: 8, z: 7.6 });
    for (let i = 0; i < 30; i++) {
      walker = walk(
        walker,
        { right: 1, forward: 1 },
        NORTH,
        1 / 30,
        moveInOffice,
      );
    }
    expect(walker.z).toBeCloseTo(7.06 + BODY_RADIUS, 3);
    expect(walker.x - 8).toBeCloseTo(WALK_SPEED * Math.SQRT1_2, 1);
    // Looks along the wall, so that the feet do not slip sideways.
    expect(walker.facing).toBeCloseTo(90, 0);
  });

  it('stands still when walking straight into a wall', () => {
    let walker = at({ x: 8, z: 7.6 });
    for (let i = 0; i < 30; i++) {
      walker = walk(walker, FORWARD, NORTH, 1 / 30, moveInOffice);
    }
    const next = walk(walker, FORWARD, NORTH, 1 / 30, moveInOffice);
    expect(distance(walker, next)).toBeLessThan(1e-9);
    expect(next.facing).toBeCloseTo(180);
  });

  it('gives the same result with few and with many frames', () => {
    const ends = [5, 30, 120].map((fps) => {
      let walker = at({ x: 19, z: 8.4 });
      for (let i = 0; i < fps * 2; i++) {
        walker = walk(
          walker,
          { right: -1, forward: 1 },
          NORTH,
          1 / fps,
          moveInOffice,
        );
      }
      return walker;
    });
    for (const end of ends) expect(distance(end, ends[0]!)).toBeLessThan(0.1);
  });
});

describe('collisions with furniture and people', () => {
  it('stops at every item, from every free side', () => {
    let tested = 0;
    for (const item of PLACEMENTS) {
      const area = placedFootprint(item);
      if (!area) continue;
      const middle = { x: area.x + area.width / 2, z: area.z + area.depth / 2 };
      for (const [dx, dz] of [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ] as const) {
        const from = {
          x: middle.x + dx * (area.width / 2 + 0.5),
          z: middle.z + dz * (area.depth / 2 + 0.5),
        };
        if (!canStandAt(from)) continue;
        tested += 1;
        let walker = at(from);
        for (let i = 0; i < 8; i++) {
          const view = viewTowards(walker, middle);
          walker = walk(walker, FORWARD, view, 0.25, moveInOffice);
          expectTouchesNothing(walker, item.asset);
        }
      }
    }
    expect(tested).toBeGreaterThan(300);
  });

  it('never lets the CEO share a place with an employee', () => {
    expect(EMPLOYEES).toHaveLength(7);
    for (const { place, displayName } of EMPLOYEES) {
      let approaches = 0;
      for (let angle = 0; angle < 360; angle += 15) {
        const radians = (angle * Math.PI) / 180;
        const from = {
          x: place.x + Math.sin(radians) * 0.9,
          z: place.z + Math.cos(radians) * 0.9,
        };
        if (!canStandAt(from)) continue;
        approaches += 1;
        let walker = at(from);
        for (let i = 0; i < 20; i++) {
          const view = viewTowards(walker, place);
          walker = walk(walker, FORWARD, view, 0.1, moveInOffice);
          expectTouchesNothing(walker, displayName);
        }
      }
      expect(approaches, displayName).toBeGreaterThan(0);
      expect(canStandAt(place)).toBe(false);
      expect(planRoute(CEO.place, place)).toBeNull();
    }
  });

  it('stays free after a long random walk with varying frame times', () => {
    // A fixed sequence, so that a failure can be repeated.
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let walker = at(CEO.place);
    let covered = 0;
    for (let leg = 0; leg < 400; leg++) {
      const angle = random() * 2 * Math.PI;
      const view = { x: Math.sin(angle), z: Math.cos(angle) };
      const input = {
        right: Math.round(random() * 2 - 1),
        forward: Math.round(random() * 2 - 1),
      };
      for (let i = 0; i < 10; i++) {
        const next = walk(walker, input, view, random() * 0.3, moveInOffice);
        covered += distance(walker, next);
        walker = next;
        if (!canStandAt(walker)) expectTouchesNothing(walker, `leg ${leg}`);
      }
    }
    expectTouchesNothing(walker, 'end');
    expect(covered).toBeGreaterThan(300);
  });
});

describe('doors', () => {
  const DOORS = buildDoorways(ROOMS).filter(({ at: z }) => z < OFFICE_DEPTH);

  it.each(DOORS.map((door) => [door.room.name, door] as const))(
    'lets the CEO through to %s, straight and diagonally',
    (_name, door) => {
      const middle = (door.from + door.to) / 2;
      for (const sideways of [-0.5, 0, 0.5]) {
        for (const direction of [-1, 1]) {
          let walker = at({ x: middle - sideways, z: door.at - direction });
          if (!canStandAt(walker)) continue;
          const view = { x: sideways, z: direction };
          for (let i = 0; i < 12; i++) {
            walker = walk(walker, FORWARD, view, 0.05, moveInOffice);
          }
          expect((walker.z - door.at) * direction).toBeGreaterThan(0.2);
        }
      }
    },
  );

  it('is found for every enclosed room, and nowhere else', () => {
    const enclosed = ROOMS.filter((room) => room.enclosed);
    for (const room of enclosed) {
      const doors = DOORS.filter((door) => door.room === room);
      expect(doors.length, room.id).toBeGreaterThan(0);
      const inside = NAVIGATION_TARGETS.find(
        ({ roomId }) => roomId === room.id,
      );
      if (!inside) continue;
      const [spot] = inside.spots;
      const occupant = EMPLOYEES.find(
        ({ place }) => distance(place, spot!) < 0.01,
      )?.personId;
      const route = planRoute({ x: 16, z: 23 }, spot!, occupant);
      expect(route, room.id).not.toBeNull();
      const entered = follow({ x: 16, z: 23 }, route!).findIndex(
        ({ x, z }) =>
          x > room.x &&
          x < room.x + room.width &&
          z > room.z &&
          z < room.z + room.depth,
      );
      const place = follow({ x: 16, z: 23 }, route!)[entered]!;
      const used = doors.some(
        (door) =>
          Math.abs(place.z - door.at) < 0.2 &&
          place.x > door.from &&
          place.x < door.to,
      );
      expect(used, room.id).toBe(true);
    }
  });
});

const spotIn = (id: string, index = 0): Point =>
  NAVIGATION_TARGETS.find((target) => target.id === id)!.spots[index]!;

describe('routes', () => {
  const JOURNEYS: readonly (readonly [string, Point, Point])[] = [
    ['CEO office to cafeteria', CEO.place, spotIn('cafe')],
    ['CEO office to meeting room', CEO.place, spotIn('meetings')],
    ['Reception to Research', spotIn('reception'), { x: 33.5, z: 14 }],
    ['Development to Finance', { x: 23.25, z: 12 }, { x: 22.5, z: 5.5 }],
    [
      'Collaboration lounge to Languages & Library',
      spotIn('collaboration'),
      { x: 4.6, z: 10.4 },
    ],
  ];

  it.each(JOURNEYS)('%s, touching nothing', (_name, from, to) => {
    expect(canStandAt(from)).toBe(true);
    const route = planRoute(from, to)!;
    expect(route).not.toBeNull();
    for (const fps of [5, 60]) {
      const places = follow(from, route, fps);
      expect(distance(places.at(-1)!, to)).toBeLessThan(1e-9);
      for (const place of places) expectTouchesNothing(place, `${fps} FPS`);
    }
    // Not only where frames happen to fall, but everywhere in between.
    expect(isRouteClear(from, route)).toBe(true);
  });

  it('turns gently, except where there is no space for it', () => {
    for (const [name, from, to] of JOURNEYS) {
      const points = [from, ...planRoute(from, to)!].filter(
        (point, i, all) => i === 0 || distance(point, all[i - 1]!) > 0.001,
      );
      let sharp = 0;
      for (let i = 1; i < points.length - 1; i++) {
        const [a, b, c] = [points[i - 1]!, points[i]!, points[i + 1]!];
        const first = Math.atan2(b.x - a.x, b.z - a.z);
        const second = Math.atan2(c.x - b.x, c.z - b.z);
        const turn = Math.abs(Math.sin((second - first) / 2)) * 2;
        if (turn > (40 * Math.PI) / 180) sharp += 1;
      }
      expect(sharp, name).toBe(0);
    }
  });

  it('connects every room with every other room', () => {
    // Just inside the first entrance of each.
    const rooms = ROOMS.map(({ id, entrances, z, depth }) => {
      const [{ x, side }] = entrances as [Entrance];
      return { id, point: { x, z: side === 'north' ? z + 1 : z + depth - 1 } };
    });
    expect(rooms).toHaveLength(15);
    for (const [i, from] of rooms.entries()) {
      for (const to of rooms.slice(i + 1)) {
        const route = planRoute(from.point, to.point);
        expect(route, `${from.id} to ${to.id}`).not.toBeNull();
        expect(isRouteClear(from.point, route!)).toBe(true);
      }
    }
  });

  it('is not much longer than necessary', () => {
    // Along the empty corridor, and there and back.
    const [a, b] = [
      { x: 3, z: 8 },
      { x: 36, z: 8 },
    ];
    expect(planRoute(a, b)).toEqual([b]);
    for (const [name, from, to] of JOURNEYS) {
      const length = (start: Point, route: readonly Point[]) =>
        route.reduce(
          (sum, point, i) => sum + distance(route[i - 1] ?? start, point),
          0,
        );
      const there = length(from, planRoute(from, to)!);
      const back = length(to, planRoute(to, from)!);
      expect(Math.abs(there - back), name).toBeLessThan(0.05 * there);
    }
  });

  it('starts from wherever the CEO ends up while touching something', () => {
    let walker = at({ x: 8, z: 7.6 });
    for (let i = 0; i < 20; i++) {
      walker = walk(
        walker,
        { right: 1, forward: 1 },
        NORTH,
        0.05,
        moveInOffice,
      );
    }
    expect(planRoute(walker, spotIn('cafe'))).not.toBeNull();
  });

  it('can be replaced on the way', () => {
    const first = planRoute(CEO.place, spotIn('cafe'))!;
    const place = follow(CEO.place, first)[60]!;
    const second = planRoute(place, spotIn('meetings'))!;
    const places = follow(place, second);
    expect(distance(places.at(-1)!, spotIn('meetings'))).toBeLessThan(1e-9);
    for (const point of places) expectTouchesNothing(point, 'replaced');
  });
});

describe('unreachable destinations', () => {
  it('rejects walls, glass, furniture and the outside', () => {
    const glass = WALLS.find(({ kind }) => kind === 'glass')!;
    for (const point of [
      { x: 10, z: 3 },
      { x: (glass.from + glass.to) / 2, z: glass.at },
      { x: 5.1, z: 3.1 },
      { x: -2, z: 8 },
      { x: 16, z: OFFICE_DEPTH + 1 },
      { x: OFFICE_WIDTH - 0.1, z: 8 },
    ]) {
      expect(planRoute(CEO.place, point)).toBeNull();
    }
  });

  it('rejects free floor that is closed off', () => {
    // The chairs at the developer table are too close to the bookshelves.
    const pocket = { x: 19.2, z: 12.6 };
    expect(canStandAt(pocket)).toBe(true);
    expect(planRoute(CEO.place, pocket)).toBeNull();
    const daniel = EMPLOYEES.find(({ displayName }) =>
      displayName.startsWith('Daniel'),
    )!;
    expect(
      planRoute({ x: 23.25, z: 8 }, daniel.place, daniel.personId),
    ).not.toBeNull();
  });
});

describe('a room with a wall, for people who move', () => {
  const room = () =>
    new Space({
      width: 10,
      depth: 6,
      margin: 0.4,
      radius: 0.3,
      // Openings at the north and south end.
      areas: [{ x: 4.9, z: 1.5, width: 0.2, depth: 3 }],
    });
  const from = { x: 2, z: 2 };
  const to = { x: 8, z: 2 };

  it('finds the other opening when somebody blocks the first', () => {
    const space = room();
    const finder = new Pathfinder(space);
    const crossing = (route: readonly Point[] | null) =>
      follow(from, route!).find(({ x }) => x > 5)!.z;
    expect(crossing(finder.findRoute(from, to))).toBeLessThan(1.5);
    const { revision } = space;
    space.setPerson('someone', { x: 5, z: 0.9 });
    expect(space.revision).toBeGreaterThan(revision);
    expect(crossing(finder.findRoute(from, to))).toBeGreaterThan(4.5);
    space.setPerson('another', { x: 5, z: 5.1 });
    expect(finder.findRoute(from, to)).toBeNull();
    space.removePerson('someone');
    expect(crossing(finder.findRoute(from, to))).toBeLessThan(1.5);
  });

  it('does not count people as being in their own way', () => {
    const space = room();
    space.setPerson('walker', from);
    expect(space.isFree(from)).toBe(false);
    expect(space.isFree(from, 'walker')).toBe(true);
    expect(new Pathfinder(space).findRoute(from, to, 'walker')).not.toBeNull();
    expect(space.slide(from, 1, 0, 'walker').x).toBeCloseTo(3);
  });

  it('walks round a corner instead of sticking to it', () => {
    const space = room();
    let place: Point = { x: 4, z: 1.35 };
    for (let i = 0; i < 100; i++) place = space.slide(place, 0.05, 0);
    expect(place.x).toBeGreaterThan(8);
  });

  it('does not pass through the wall in one very long step', () => {
    const end = room().slide({ x: 2, z: 3 }, 100, 0);
    expect(end.x).toBeCloseTo(4.6, 3);
  });
});

describe('navigation targets', () => {
  it('covers every workstation and the shared places', () => {
    const ids = NAVIGATION_TARGETS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [
      'ceo-office',
      'meetings',
      'cafe',
      'collaboration',
      'lounge-games',
      'reception',
      'innovation-lab',
    ]) {
      expect(ids).toContain(id);
    }
    for (const { departmentId, id } of ROOMS) {
      if (!departmentId) continue;
      expect(
        NAVIGATION_TARGETS.some(
          ({ roomId, kind }) => roomId === id && kind === 'workstation',
        ),
        id,
      ).toBe(true);
    }
  });

  it('has room for the whole team where the team can meet', () => {
    for (const { id, kind, spots, roomId } of NAVIGATION_TARGETS) {
      const room = ROOMS.find((candidate) => candidate.id === roomId)!;
      if (kind === 'room' && id !== 'ceo-office') {
        expect(spots.length, id).toBeGreaterThanOrEqual(7);
      }
      spots.forEach((spot, i) => {
        expect(spot.x > room.x && spot.x < room.x + room.width, id).toBe(true);
        expect(spot.z > room.z && spot.z < room.z + room.depth, id).toBe(true);
        for (const other of spots.slice(i + 1)) {
          expect(distance(spot, other), id).toBeGreaterThan(2 * BODY_RADIUS);
        }
      });
    }
  });

  it('can be reached by all seven employees from where they stand', () => {
    const isTaken = (spot: Point, personId: string) =>
      EMPLOYEES.some(
        (other) =>
          other.personId !== personId &&
          distance(other.place, spot) < 2 * BODY_RADIUS,
      );
    // Every spot from one place, and every target from all places.
    const hall = { x: 16, z: 23 };
    for (const { id, spots } of NAVIGATION_TARGETS) {
      for (const spot of spots) {
        if (isTaken(spot, '')) continue;
        expect(planRoute(hall, spot), id).not.toBeNull();
      }
      const [first] = spots;
      for (const { personId, place, displayName } of EMPLOYEES) {
        if (isTaken(first!, personId)) continue;
        const route = planRoute(place, first!, personId);
        expect(route, `${displayName} to ${id}`).not.toBeNull();
      }
    }
  });

  it('leaves everyone in place: nothing moves employees yet', () => {
    expect(OFFICE_SPACE.others()).toHaveLength(7);
    for (const { place } of EMPLOYEES) {
      expect(OFFICE_SPACE.others()).toContainEqual({ x: place.x, z: place.z });
    }
  });
});
