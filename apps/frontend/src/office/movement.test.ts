import { EDGE_MARGIN } from '@office/shared/office/floor.ts';
import { OrthographicCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { applyCameraAction, resetCamera } from './camera.ts';
import { OFFICE_DEPTH, OFFICE_WIDTH } from '@office/shared/office/layout.ts';
import {
  followRoute,
  isActive,
  walk,
  WALK_SPEED,
  type Point,
  type Walker,
} from './movement.ts';
import { NO_MOVEMENT, type MovementInput } from './movementKeys.ts';
import { Staff } from './people/staff.ts';
import { AVATARS } from './people/avatars.ts';

const START: Walker = { x: 19, z: 15, heading: 0, facing: 0 };
/** Looking north, as if standing at the main entrance. */
const NORTH = { x: 0, z: -1 };
const FORWARD: MovementInput = { right: 0, forward: 1 };
const RIGHT: MovementInput = { right: 1, forward: 0 };

function walkFor(
  seconds: number,
  fps: number,
  input: MovementInput,
  { from = START, view = NORTH } = {},
): Walker {
  let walker = from;
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    walker = walk(walker, input, view, 1 / fps);
  }
  return walker;
}

const distance = (a: Walker, b: Walker) => Math.hypot(a.x - b.x, a.z - b.z);

describe('walking', () => {
  it.each([10, 24, 30, 60, 144])('covers the same ground at %i FPS', (fps) => {
    const end = walkFor(2, fps, FORWARD);
    expect(end.x).toBeCloseTo(START.x);
    expect(end.z).toBeCloseTo(START.z - WALK_SPEED * 2);
  });

  it('covers the same ground when the frame rate varies', () => {
    let walker = START;
    for (const seconds of [0.01, 0.2, 0.04, 0.007, 0.1, 0.143]) {
      walker = walk(walker, FORWARD, NORTH, seconds);
    }
    expect(distance(walker, START)).toBeCloseTo(WALK_SPEED * 0.5);
  });

  it('is as fast diagonally as straight', () => {
    const end = walkFor(1, 60, { right: 1, forward: 1 });
    expect(distance(end, START)).toBeCloseTo(WALK_SPEED);
    expect(end.x - START.x).toBeCloseTo(START.z - end.z);
  });

  it('does not leap after a long pause', () => {
    const end = walk(START, FORWARD, NORTH, 30);
    expect(distance(end, START)).toBeLessThan(1);
  });

  it.each([0, 3, 6, 12, 19])(
    'follows the screen after turning the camera %i steps',
    (steps) => {
      const camera = new OrthographicCamera();
      const target = new Vector3();
      resetCamera(camera, target, 20);
      for (let i = 0; i < steps; i++) {
        applyCameraAction('rotate-right', camera, target, 20);
      }
      const view = camera.getWorldDirection(new Vector3());
      camera.updateMatrixWorld();
      const onScreen = ({ x, z }: Walker) =>
        new Vector3(x, 0, z).applyMatrix4(camera.matrixWorldInverse);
      const from = onScreen(START);
      const up = onScreen(walk(START, FORWARD, view, 0.1)).sub(from);
      expect(up.x).toBeCloseTo(0);
      expect(up.y).toBeGreaterThan(0.1);
      const right = onScreen(walk(START, RIGHT, view, 0.1)).sub(from);
      expect(right.x).toBeCloseTo(WALK_SPEED * 0.1);
      expect(right.y).toBeCloseTo(0);
    },
  );
});

describe('turning', () => {
  it.each([
    ['north', FORWARD, 180],
    ['east', RIGHT, 90],
    ['south', { right: 0, forward: -1 }, 0],
    ['west', { right: -1, forward: 0 }, -90],
  ])('ends up facing %s when walking there', (_name, input, degrees) => {
    const { heading } = walkFor(1, 60, input);
    expect(Math.cos(((heading - degrees) * Math.PI) / 180)).toBeCloseTo(1);
  });

  it('turns gradually, the short way round, at any frame rate', () => {
    const from = { ...START, heading: 170, facing: 170 };
    // Towards the west-north-west, which is 40 degrees further.
    const radians = (210 * Math.PI) / 180;
    const view = { x: Math.sin(radians), z: Math.cos(radians) };
    const turned = [30, 60, 120].map((fps) => {
      const { heading } = walkFor(0.1, fps, FORWARD, { from, view });
      return (heading + 360) % 360;
    });
    for (const heading of turned) {
      expect(heading).toBeGreaterThan(180);
      expect(heading).toBeLessThan(209);
      expect(heading).toBeCloseTo(turned[0]!);
    }
  });

  it('finishes a turn after the key is released, then rests', () => {
    let walker = walk(START, RIGHT, NORTH, 1 / 60);
    const { x, z } = walker;
    expect(isActive(walker, NO_MOVEMENT)).toBe(true);
    for (let i = 0; i < 60; i++) {
      walker = walk(walker, NO_MOVEMENT, NORTH, 1 / 60);
    }
    expect(walker).toMatchObject({ x, z });
    expect(walker.heading).toBeCloseTo(90);
    expect(isActive(walker, NO_MOVEMENT)).toBe(false);
  });
});

describe('office boundaries', () => {
  it('stops at every edge and in every corner', () => {
    for (const right of [-1, 0, 1]) {
      for (const forward of [-1, 0, 1]) {
        const { x, z } = walkFor(30, 20, { right, forward });
        const edge = (step: number, start: number, size: number) =>
          step === 0 ? start : step < 0 ? EDGE_MARGIN : size - EDGE_MARGIN;
        expect(x).toBeCloseTo(edge(right, START.x, OFFICE_WIDTH));
        expect(z).toBeCloseTo(edge(-forward, START.z, OFFICE_DEPTH));
      }
    }
  });

  it('slides along an edge instead of sticking to it', () => {
    const from = { ...START, z: EDGE_MARGIN };
    const end = walkFor(1, 60, { right: 1, forward: 1 }, { from });
    expect(end.z).toBe(EDGE_MARGIN);
    expect(end.x - from.x).toBeCloseTo(WALK_SPEED * Math.SQRT1_2);
  });
});

describe('who moves', () => {
  it('moves only the CEO, who starts inside the boundaries', () => {
    const moved = AVATARS.filter(
      ({ personId, controlledByOwner }) =>
        controlledByOwner && !new Staff().viewOf(personId),
    );
    expect(moved.map(({ personId }) => personId)).toEqual([
      AVATARS.find(({ controlledByOwner }) => controlledByOwner)!.personId,
    ]);
    const { place } = moved[0]!;
    const start = { ...place, facing: place.heading };
    expect(walk(start, NO_MOVEMENT, NORTH, 1)).toEqual(start);
  });
});

describe('walking to a place', () => {
  function follow(route: readonly Point[], fps: number, from = START) {
    let walker = from;
    let left = route;
    let frames = 0;
    while (left.length > 0 && frames < 100 * fps) {
      ({ walker, route: left } = followRoute(walker, left, 1 / fps));
      frames += 1;
    }
    return { walker, seconds: frames / fps };
  }

  it.each([10, 24, 60, 144])(
    'arrives exactly, at walking speed, at %i FPS',
    (fps) => {
      const destination = { x: 23.7, z: 9.1 };
      const { walker, seconds } = follow([destination], fps);
      expect(walker).toMatchObject(destination);
      const expected =
        Math.hypot(destination.x - START.x, destination.z - START.z) /
        WALK_SPEED;
      expect(seconds).toBeGreaterThanOrEqual(expected - 1e-6);
      expect(seconds).toBeLessThanOrEqual(expected + 1 / fps + 1e-6);
    },
  );

  it('turns towards the destination, and finishes turning after arrival', () => {
    const first = followRoute(START, [{ x: 19.1, z: 15 }], 1 / 60);
    expect(first.walker.facing).toBeCloseTo(90);
    expect(first.walker.heading).toBeGreaterThan(0);
    expect(first.walker.heading).toBeLessThan(90);
    let { walker } = follow([{ x: 19.1, z: 15 }], 60);
    expect(isActive(walker, NO_MOVEMENT)).toBe(true);
    for (let i = 0; i < 60; i++) {
      walker = walk(walker, NO_MOVEMENT, NORTH, 1 / 60);
    }
    expect(walker).toMatchObject({ x: 19.1, z: 15 });
    expect(walker.heading).toBeCloseTo(90);
    expect(isActive(walker, NO_MOVEMENT)).toBe(false);
  });

  it('replaces the destination from wherever the CEO is', () => {
    const { walker } = followRoute(START, [{ x: 30, z: 15 }], 0.2);
    expect(walker.x).toBeCloseTo(START.x + WALK_SPEED * 0.2);
    const end = follow([{ x: 16, z: 8 }], 60, walker);
    expect(end.walker).toMatchObject({ x: 16, z: 8 });
  });

  it('passes through several points without losing speed at corners', () => {
    const route = [
      { x: 20, z: 15 },
      { x: 20, z: 16 },
      { x: 21, z: 16 },
    ];
    const corner = followRoute(START, route, 0.2);
    expect(corner.route).toHaveLength(3);
    let step = followRoute(corner.walker, corner.route, 0.2);
    expect(step.walker.x).toBeCloseTo(20);
    expect(step.walker.z).toBeCloseTo(15.2);
    expect(step.route).toHaveLength(2);
    step = followRoute(step.walker, step.route, 0.25);
    const end = follow(step.route, 60, step.walker);
    expect(end.walker).toMatchObject({ x: 21, z: 16 });
  });

  it('stays put when the destination is where the CEO already is', () => {
    const { walker, route } = followRoute(START, [START], 1 / 60);
    expect(walker).toEqual(START);
    expect(route).toEqual([]);
    expect(isActive(walker, NO_MOVEMENT, route)).toBe(false);
  });
});
