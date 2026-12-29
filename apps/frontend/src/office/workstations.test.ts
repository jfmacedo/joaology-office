import { INITIAL_TEAM } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { PLACEMENTS, placedFootprint } from './furniture/placements.ts';
import { ROOMS, type Rect } from './layout.ts';
import { WALLS, footprint } from './walls.ts';
import { WORKSTATIONS } from './workstations.ts';

const inRoom = (roomId: string) =>
  WORKSTATIONS.filter((workstation) => workstation.roomId === roomId);

describe('workstations', () => {
  it('has four places in Research and Development and one per other office', () => {
    const counts = ROOMS.map(({ id }) => [id, inRoom(id).length] as const);
    expect(Object.fromEntries(counts.filter(([, count]) => count > 0))).toEqual(
      {
        'ceo-office': 1,
        operations: 1,
        finance: 1,
        education: 1,
        cybersecurity: 1,
        languages: 1,
        research: 4,
        development: 4,
      },
    );
    expect(new Set(WORKSTATIONS.map(({ id }) => id)).size).toBe(14);
  });

  it.each(WORKSTATIONS)('has a chair facing the same way at $id', (place) => {
    const chairs = PLACEMENTS.filter(
      ({ asset, roomId, x, z, turn }) =>
        asset.endsWith('-chair') &&
        roomId === place.roomId &&
        Math.abs(x - place.x) < 0.001 &&
        Math.abs(z - place.z) < 0.001 &&
        turn === place.turn,
    );
    expect(chairs).toHaveLength(1);
  });

  it('uses the areas reserved in the floor plan, one seat each', () => {
    for (const room of ROOMS) {
      for (const area of room.workstations ?? []) {
        const seats = inRoom(room.id).filter(
          ({ x, z }) =>
            x > area.x &&
            x < area.x + area.width &&
            z > area.z &&
            z < area.z + area.depth,
        );
        expect(seats, room.id).toHaveLength(1);
      }
    }
  });
});

describe('standing places', () => {
  const obstacles = [
    ...PLACEMENTS.flatMap((item) => placedFootprint(item) ?? []),
    ...WALLS.map((run) => footprint(run)),
  ];
  const distance = (area: Rect, x: number, z: number) =>
    Math.hypot(
      Math.max(area.x - x, 0, x - area.x - area.width),
      Math.max(area.z - z, 0, z - area.z - area.depth),
    );

  it.each(WORKSTATIONS)('are free and close to the desk at $id', (place) => {
    const { standing, roomId } = place;
    const room = ROOMS.find(({ id }) => id === roomId)!;
    expect(distance(room, standing.x, standing.z)).toBe(0);
    for (const obstacle of obstacles) {
      expect(distance(obstacle, standing.x, standing.z)).toBeGreaterThanOrEqual(
        0.29,
      );
    }
    expect(Math.hypot(standing.x - place.x, standing.z - place.z)).toBeLessThan(
      1.5,
    );
    for (const entrance of room.entrances) {
      const doorZ = entrance.side === 'north' ? room.z : room.z + room.depth;
      expect(
        Math.hypot(standing.x - entrance.x, standing.z - doorZ),
      ).toBeGreaterThan(1);
    }
  });
});

describe('team in the office', () => {
  it('gives every department one room', () => {
    const rooms = ROOMS.filter(({ kind }) => kind === 'department');
    expect(rooms.map(({ departmentId }) => departmentId).toSorted()).toEqual(
      INITIAL_TEAM.departments.map(({ id }) => id).toSorted(),
    );
  });

  it.each(INITIAL_TEAM.employees)(
    'seats $displayName in the room of the department',
    ({ departmentId, workstationId }) => {
      const seat = WORKSTATIONS.find(({ id }) => id === workstationId);
      const room = ROOMS.find(({ id }) => id === seat?.roomId);
      expect(room?.departmentId).toBe(departmentId);
    },
  );

  it('seats the CEO in the CEO office', () => {
    const { workstationId } = INITIAL_TEAM.ceo;
    const seat = WORKSTATIONS.find(({ id }) => id === workstationId);
    const room = ROOMS.find(({ id }) => id === seat?.roomId);
    expect(room?.kind).toBe('ceo');
  });
});
