import { BODY_RADIUS, EDGE_MARGIN } from '@office/shared/office/floor.ts';
import { describe, expect, it } from 'vitest';
import {
  PLACEMENTS,
  placedFootprint,
} from '@office/shared/office/placements.ts';
import {
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  ROOMS,
  ROUTES,
} from '@office/shared/office/layout.ts';

import { AVATARS } from './people/avatars.ts';
import { canStandAt, planRoute } from './walkable.ts';

const FREE = { x: 16, z: 8 };

describe('destinations', () => {
  it('accepts the marked routes, up to every entrance', () => {
    for (const { from, to } of ROUTES) {
      for (const part of [0, 0.25, 0.5, 0.75, 1]) {
        const x = from[0] + (to[0] - from[0]) * part;
        const z = from[1] + (to[1] - from[1]) * part;
        // The main entrance itself is on the edge of the floor.
        if (z > OFFICE_DEPTH - EDGE_MARGIN) continue;
        expect(canStandAt({ x, z }), `${x}, ${z}`).toBe(true);
      }
    }
  });

  it('has free floor in every room', () => {
    for (const room of ROOMS) {
      let free = 0;
      for (let x = room.x; x < room.x + room.width; x += 0.5) {
        for (let z = room.z; z < room.z + room.depth; z += 0.5) {
          if (canStandAt({ x, z })) free += 1;
        }
      }
      expect(free, room.id).toBeGreaterThan(10);
    }
  });

  it.each([
    [-1, 8],
    [OFFICE_WIDTH + 1, 8],
    [16, -1],
    [16, OFFICE_DEPTH + 1],
    [EDGE_MARGIN - 0.01, 8],
    [16, OFFICE_DEPTH - EDGE_MARGIN + 0.01],
    [Number.NaN, 8],
  ])('rejects %d, %d, outside the office', (x, z) => {
    expect(planRoute(FREE, { x, z })).toBeNull();
  });

  it('rejects every blocking piece of furniture and its edge', () => {
    for (const placement of PLACEMENTS) {
      const area = placedFootprint(placement);
      if (!area) continue;
      expect(canStandAt(placement), placement.asset).toBe(false);
      const beside = { x: area.x - BODY_RADIUS / 2, z: placement.z };
      expect(canStandAt(beside), placement.asset).toBe(false);
    }
  });

  it('rejects walls and employees, but not where the CEO stands', () => {
    expect(canStandAt({ x: 10, z: 3 })).toBe(false);
    for (const { place, controlledByOwner } of AVATARS) {
      expect(canStandAt(place)).toBe(controlledByOwner);
    }
  });

  it('plans a route that ends exactly at the destination', () => {
    const destination = { x: 20, z: 8 };
    expect(planRoute(FREE, destination)?.at(-1)).toEqual(destination);
  });
});
