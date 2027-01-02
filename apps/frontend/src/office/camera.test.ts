import { OrthographicCamera, Spherical, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_ZOOM_FACTOR,
  MIN_ZOOM_FACTOR,
  PAN_LIMIT_X,
  PAN_LIMIT_Z,
  applyCameraAction,
  baseZoom,
  followPlace,
  limitPan,
  resetCamera,
  resizeZoom,
} from './camera.ts';
import type { CameraAction } from './cameraActions.ts';

const BASE = 30;

describe('camera', () => {
  let camera: OrthographicCamera;
  let target: Vector3;

  const repeat = (action: CameraAction, times: number) => {
    for (let i = 0; i < times; i++) {
      applyCameraAction(action, camera, target, BASE);
    }
  };
  const offset = () => new Vector3().subVectors(camera.position, target);

  beforeEach(() => {
    camera = new OrthographicCamera();
    target = new Vector3(5, 0, 5);
    resetCamera(camera, target, BASE);
  });

  it('follows a place without turning, and arrives', () => {
    applyCameraAction('rotate-left', camera, target, BASE);
    const before = offset();
    const goal = { x: -12, z: 7, zoom: BASE * 3 };
    let frames = 0;
    while (followPlace(camera, target, goal, 1 / 60)) frames++;
    expect(frames).toBeGreaterThan(20);
    expect(frames).toBeLessThan(180);
    expect(target.toArray()).toEqual([-12, 0, 7]);
    expect(camera.zoom).toBeCloseTo(BASE * 3);
    expect(offset().distanceTo(before)).toBeLessThan(1e-6);
  });

  it('is there at once with reduced movement', () => {
    const goal = { x: 3, z: -4, zoom: BASE * 2 };
    expect(followPlace(camera, target, goal)).toBe(false);
    expect(target.toArray()).toEqual([3, 0, -4]);
    expect(camera.zoom).toBeCloseTo(BASE * 2);
  });

  it('starts centred with equal isometric axes', () => {
    expect(target.toArray()).toEqual([0, 0, 0]);
    expect(camera.position.x).toBeCloseTo(camera.position.y);
    expect(camera.position.z).toBeCloseTo(camera.position.y);
  });

  it('keeps zoom within its limits', () => {
    repeat('zoom-in', 50);
    expect(camera.zoom).toBeCloseTo(BASE * MAX_ZOOM_FACTOR);
    repeat('zoom-out', 50);
    expect(camera.zoom).toBeCloseTo(BASE * MIN_ZOOM_FACTOR);
  });

  it.each(['pan-left', 'pan-right', 'pan-up', 'pan-down'] as const)(
    'keeps %s within its limits without changing the angle',
    (action) => {
      const before = offset();
      repeat(action, 100);
      expect(Math.abs(target.x)).toBeLessThanOrEqual(PAN_LIMIT_X);
      expect(Math.abs(target.z)).toBeLessThanOrEqual(PAN_LIMIT_Z);
      expect(target.length()).toBeGreaterThan(1);
      expect(offset().distanceTo(before)).toBeCloseTo(0);
    },
  );

  it('pans relative to the current view', () => {
    applyCameraAction('pan-right', camera, target, BASE);
    const onScreen = target.clone().applyQuaternion(camera.quaternion.invert());
    expect(onScreen.x).toBeCloseTo(1.5);
    expect(onScreen.y).toBeCloseTo(0);
  });

  it('returns to the same place after a full turn, keeping its tilt', () => {
    const start = camera.position.clone();
    const tilt = new Spherical().setFromVector3(offset()).phi;
    repeat('rotate-right', 6);
    expect(camera.position.distanceTo(start)).toBeGreaterThan(1);
    expect(new Spherical().setFromVector3(offset()).phi).toBeCloseTo(tilt);
    repeat('rotate-right', 18);
    expect(camera.position.distanceTo(start)).toBeCloseTo(0);
  });

  it('brings an out-of-range target back together with the camera', () => {
    const before = offset();
    target.add(new Vector3(100, 0, -100));
    camera.position.add(new Vector3(100, 0, -100));
    limitPan(camera, target);
    expect(target.toArray()).toEqual([PAN_LIMIT_X, 0, -PAN_LIMIT_Z]);
    expect(offset().distanceTo(before)).toBeCloseTo(0);
  });

  it('resets every change', () => {
    const start = camera.position.clone();
    repeat('pan-left', 3);
    repeat('rotate-left', 2);
    repeat('zoom-in', 4);
    applyCameraAction('reset', camera, target, BASE);
    expect(camera.position.distanceTo(start)).toBeCloseTo(0);
    expect(camera.zoom).toBe(BASE);
  });

  it('keeps the relative zoom after a resize', () => {
    camera.zoom = BASE * 2;
    resizeZoom(camera, BASE, BASE / 3);
    expect(camera.zoom).toBeCloseTo((BASE / 3) * 2);
  });

  it.each([
    [1600, 700],
    [1000, 1000],
    [340, 600],
  ])('shows the whole office in a %i x %i view', (width, height) => {
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    resetCamera(camera, target, baseZoom(width, height));
    camera.updateMatrixWorld();
    for (const x of [-20, 20]) {
      for (const y of [-0.6, 3]) {
        for (const z of [-16, 16]) {
          const point = new Vector3(x, y, z).project(camera);
          expect(Math.abs(point.x)).toBeLessThan(1);
          expect(Math.abs(point.y)).toBeLessThan(1);
        }
      }
    }
  });

  it('tolerates an empty view', () => {
    expect(baseZoom(0, 0)).toBeGreaterThan(0);
  });
});
