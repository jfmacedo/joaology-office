import { INITIAL_TEAM } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { PLACEMENTS } from './furniture/placements.ts';
import { ROOMS } from './layout.ts';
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
