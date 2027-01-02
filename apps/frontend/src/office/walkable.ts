import { furnishedSpace } from '@office/shared/office/floor.ts';
import { Pathfinder } from '@office/shared/office/pathfinder.ts';
import { PLACEMENTS } from '@office/shared/office/placements.ts';
import { OFFICE_PLAN } from '@office/shared/office/rules.ts';
import type { Point } from './movement.ts';
import { AVATARS } from './people/avatars.ts';

/**
 * The real office: all walls, including glass, and all furniture. The
 * employees' standing places stay reserved while they are at their desks.
 */
export const OFFICE_SPACE = furnishedSpace(OFFICE_PLAN, PLACEMENTS);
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
