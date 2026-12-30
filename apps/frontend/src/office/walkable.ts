import { placedFootprint, PLACEMENTS } from './furniture/placements.ts';
import { OFFICE_DEPTH, OFFICE_WIDTH } from './layout.ts';
import { EDGE_MARGIN, type Point } from './movement.ts';
import { Pathfinder } from './navigation/pathfinder.ts';
import { Space } from './navigation/space.ts';
import { AVATARS } from './people/avatars.ts';
import { footprint, WALLS } from './walls.ts';

/**
 * Space everyone needs around the middle of the body, in metres. Standing, 97%
 * of every body is within 0.26 m, and elbows reach 0.33 m.
 */
export const BODY_RADIUS = 0.3;

/**
 * The real office: all walls, including glass, and all furniture. Employees
 * keep their standing places, also while the animation demo seats them.
 */
export const OFFICE_SPACE = new Space({
  width: OFFICE_WIDTH,
  depth: OFFICE_DEPTH,
  margin: EDGE_MARGIN,
  radius: BODY_RADIUS,
  areas: [
    ...WALLS.map((run) => footprint(run)),
    ...PLACEMENTS.flatMap((item) => placedFootprint(item) ?? []),
  ],
});
for (const { personId, place, controlledByOwner } of AVATARS) {
  if (!controlledByOwner) OFFICE_SPACE.setPerson(personId, place);
}

let pathfinder: Pathfinder | undefined;

/** Prepares the first search, so that the first click is not slower. */
export function preparePathfinding(): Pathfinder {
  return (pathfinder ??= new Pathfinder(OFFICE_SPACE));
}

/** Whether someone can stand here without touching anything. */
export function canStandAt(point: Point, personId?: string): boolean {
  return OFFICE_SPACE.isFree(point, personId);
}

/**
 * The points to walk through to a destination, or null if nobody can get there.
 * The person walking, if they have a place in the office, is left out.
 */
export function planRoute(
  from: Point,
  destination: Point,
  personId?: string,
): readonly Point[] | null {
  return preparePathfinding().findRoute(from, destination, personId);
}

/** Moves the CEO, who is not in the space, without touching anything. */
export function moveInOffice(from: Point, dx: number, dz: number): Point {
  return OFFICE_SPACE.slide(from, dx, dz);
}

/** Whether a route under way is still free. */
export function isRouteClear(from: Point, route: readonly Point[]): boolean {
  return route.every((point, i) =>
    OFFICE_SPACE.isClear(route[i - 1] ?? from, point),
  );
}
