import { OrthographicCamera, Spherical, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_ZOOM_FACTOR,
  MIN_ZOOM_FACTOR,
  PAN_LIMIT,
  applyCameraAction,
  baseZoom,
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
      expect(Math.abs(target.x)).toBeLessThanOrEqual(PAN_LIMIT);
      expect(Math.abs(target.z)).toBeLessThanOrEqual(PAN_LIMIT);
      expect(target.length()).toBeGreaterThan(1);
      expect(offset().distanceTo(before)).toBeCloseTo(0);
    },
  );

  it('pans relative to the current view', () => {
    applyCameraAction('pan-right', camera, target, BASE);
    const onScreen = target.clone().applyQuaternion(camera.quaternion.invert());
    expect(onScreen.x).toBeCloseTo(1);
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
    expect(target.toArray()).toEqual([PAN_LIMIT, 0, -PAN_LIMIT]);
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

  it('fits the shorter side and tolerates an empty view', () => {
    expect(baseZoom(1000, 500)).toBe(baseZoom(500, 1000));
    expect(baseZoom(0, 0)).toBeGreaterThan(0);
  });
});
