import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  ROOMS,
  type Side,
} from '@office/shared/office/layout.ts';
import { glassBoxes, wallBoxes } from './officeBoxes.ts';
import { looksFrom } from './ViewedFrom.tsx';
import {
  OPPOSITE,
  WALLS,
  buildDoorways,
  buildRuns,
  isLowered,
  roomBeside,
  sidesOf,
} from '@office/shared/office/walls.ts';

const SIDES: readonly Side[] = ['north', 'south', 'east', 'west'];
const CORNERS = [
  ['south', 'east'],
  ['south', 'west'],
  ['north', 'east'],
  ['north', 'west'],
] as const;
const enclosed = ROOMS.filter((room) => room.enclosed);
const runs = buildRuns(enclosed);

describe('department walls', () => {
  it('uses glass only for the front with the entrance', () => {
    for (const run of runs) {
      const isFront = sidesOf(run).some((side) => {
        const room = roomBeside(run, side);
        return (
          room?.enclosed === true &&
          room.entrances.some(
            (entrance) =>
              entrance.side === OPPOSITE[side] &&
              run.axis === 'x' &&
              run.at ===
                (entrance.side === 'south' ? room.z + room.depth : room.z),
          )
        );
      });
      expect(run.kind).toBe(isFront ? 'glass' : 'solid');
    }
  });

  it('gives every enclosed room a glass door in its entrance', () => {
    const { glass } = glassBoxes();
    for (const { from, to, at } of buildDoorways(enclosed)) {
      const leaves = glass.filter(
        ({ position: [x, , z], size: [width] }) =>
          Math.abs(z - at) > 0.05 &&
          Math.abs(z - at) < 0.1 &&
          x + width / 2 > from - 1 &&
          x - width / 2 < to + 1,
      );
      expect(leaves).toHaveLength(2);
      // The open middle is wide enough to walk through.
      const middle = (from + to) / 2;
      for (const { position, size } of leaves) {
        expect(Math.abs(position[0] - middle) - size[0] / 2).toBeGreaterThan(
          0.6,
        );
      }
    }
  });

  it('lowers a wall exactly when a room is behind it', () => {
    for (const run of runs) {
      for (const side of sidesOf(run)) {
        const behind = roomBeside(run, OPPOSITE[side]);
        expect(isLowered(run, side)).toBe(behind !== undefined);
      }
    }
  });

  it.each(CORNERS)('never hides a room floor from the %s-%s', (...corner) => {
    const direction = {
      x: corner[1] === 'east' ? 1 : -1,
      z: corner[0] === 'south' ? 1 : -1,
    };
    const walls = corner.flatMap((side) => wallBoxes(side));
    const hidden: string[] = [];
    for (const room of ROOMS) {
      for (let x = room.x + 0.8; x < room.x + room.width - 0.7; x += 0.5) {
        for (let z = room.z + 0.8; z < room.z + room.depth - 0.7; z += 0.5) {
          // Follows the default camera angle upwards from the floor.
          const blocked = walls.some(({ position, size }) => {
            for (let step = 0.1; step < 2.4; step += 0.1) {
              if (
                Math.abs(x + direction.x * step - position[0]) < size[0] / 2 &&
                Math.abs(z + direction.z * step - position[2]) < size[2] / 2 &&
                Math.abs(step - position[1]) < size[1] / 2
              ) {
                return true;
              }
            }
            return false;
          });
          if (blocked) hidden.push(`${room.id} ${x},${z}`);
        }
      }
    }
    expect(hidden).toEqual([]);
  });
});

describe('exterior walls and windows', () => {
  const exterior = WALLS.filter((run) => run.exterior);

  it('closes the whole perimeter except the main entrance', () => {
    const length = exterior.reduce((sum, run) => sum + run.to - run.from, 0);
    expect(length).toBeCloseTo(2 * (OFFICE_WIDTH + OFFICE_DEPTH) - 2.8);
  });

  it('keeps windows out of interior walls, Cybersecurity and AI Core', () => {
    const windows = WALLS.filter(({ kind }) => kind === 'window');
    expect(windows.every((run) => run.exterior)).toBe(true);
    const withWindows = new Set(
      windows.map((run) => roomBeside(run, OPPOSITE[run.exterior!])?.id),
    );
    expect(withWindows).not.toContain('cybersecurity');
    expect(withWindows).not.toContain('ai-core');
    // Operations, Development and Lounge Games do not touch the perimeter.
    expect([...withWindows].filter(Boolean).sort()).toEqual([
      'cafe',
      'ceo-office',
      'collaboration',
      'education',
      'finance',
      'innovation-lab',
      'languages',
      'meetings',
      'reception',
      'research',
    ]);
  });

  it('only shows windows defined on exterior sides', () => {
    for (const room of ROOMS) {
      const outer = {
        north: room.z === 0,
        west: room.x === 0,
        south: room.z + room.depth === OFFICE_DEPTH,
        east: room.x + room.width === OFFICE_WIDTH,
      };
      for (const side of Object.keys(room.windows ?? {}) as Side[]) {
        expect(outer[side], `${room.id} ${side}`).toBe(true);
      }
    }
  });

  it('lowers outer walls from outside and keeps them high from inside', () => {
    for (const run of exterior) {
      expect(isLowered(run, run.exterior!)).toBe(true);
      expect(isLowered(run, OPPOSITE[run.exterior!])).toBe(false);
    }
  });
});

describe('looksFrom', () => {
  it.each([
    [0.3, 0.4],
    [-0.3, 0.4],
    [0.3, -0.4],
    [-0.3, -0.4],
    [0, -1],
    [1, 0],
  ])('shows one side of each pair when looking along %d, %d', (x, z) => {
    const direction = new Vector3(x, -0.5, z);
    const visible = SIDES.filter((side) => looksFrom(side, direction));
    expect(visible).toHaveLength(2);
    expect(visible).not.toContain(z > 0.1 ? 'south' : z < -0.1 ? 'north' : '');
    expect(visible).not.toContain(x > 0.1 ? 'east' : x < -0.1 ? 'west' : '');
  });
});
