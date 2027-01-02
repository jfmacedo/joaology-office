import type { Rect } from './layout.ts';
import { placedFootprint, type Placement } from './placements.ts';
import { Space } from './space.ts';
import { footprint, type WallRun } from './walls.ts';

/**
 * Space everyone needs around the middle of the body, in metres. Standing, 97%
 * of every body is within 0.26 m, and elbows reach 0.33 m.
 */
export const BODY_RADIUS = 0.3;
/** Keeps the whole body on the floor and out of the outer walls, in metres. */
export const EDGE_MARGIN = 0.45;

export interface Floor {
  width: number;
  depth: number;
  walls: readonly WallRun[];
}

/** A floor with all its walls, including glass, and its furniture. */
export const furnishedSpace = (
  { width, depth, walls }: Floor,
  items: readonly Pick<Placement, 'asset' | 'x' | 'z' | 'turn'>[],
): Space =>
  new Space({
    width,
    depth,
    margin: EDGE_MARGIN,
    radius: BODY_RADIUS,
    areas: [
      ...walls.map((run) => footprint(run)),
      ...items.flatMap((item): Rect | [] => placedFootprint(item) ?? []),
    ],
  });
