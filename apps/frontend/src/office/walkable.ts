import { placedFootprint, PLACEMENTS } from './furniture/placements.ts';
import { OFFICE_DEPTH, OFFICE_WIDTH, type Rect } from './layout.ts';
import { EDGE_MARGIN, type Point } from './movement.ts';
import { AVATARS } from './people/avatars.ts';
import { footprint, WALLS } from './walls.ts';

/** Space the CEO needs around the middle of the body, in metres. */
export const BODY_RADIUS = 0.25;

/** Floor taken by walls, furniture and the employees, who stand still. */
const OBSTACLES: readonly Rect[] = [
  ...WALLS.map((run) => footprint(run)),
  ...PLACEMENTS.flatMap((item) => placedFootprint(item) ?? []),
  ...AVATARS.filter(({ controlledByOwner }) => !controlledByOwner).map(
    ({ place }) => ({
      x: place.x - BODY_RADIUS,
      z: place.z - BODY_RADIUS,
      width: 2 * BODY_RADIUS,
      depth: 2 * BODY_RADIUS,
    }),
  ),
];

/** Whether the CEO can stand here without touching anything. */
export function canStandAt({ x, z }: Point): boolean {
  const inside = (value: number, size: number) =>
    value >= EDGE_MARGIN && value <= size - EDGE_MARGIN;
  if (!inside(x, OFFICE_WIDTH) || !inside(z, OFFICE_DEPTH)) return false;
  return OBSTACLES.every((area) => {
    const dx = Math.max(area.x - x, 0, x - area.x - area.width);
    const dz = Math.max(area.z - z, 0, z - area.z - area.depth);
    return Math.hypot(dx, dz) >= BODY_RADIUS;
  });
}

/**
 * The points to walk through to a destination, or null if nobody can stand
 * there. For now this is a straight line, which may cross walls and furniture.
 * Pathfinding (P08) only has to return more points.
 */
export function planRoute(
  _from: Point,
  destination: Point,
): readonly Point[] | null {
  return canStandAt(destination) ? [destination] : null;
}
