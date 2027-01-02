import {
  MathUtils,
  Spherical,
  Vector3,
  type OrthographicCamera,
  type Vector3Like,
} from 'three';
import type { CameraAction } from './cameraActions.ts';
import { OFFICE_DEPTH, OFFICE_WIDTH } from '@office/shared/office/layout.ts';

/** Metres that must fit across and down the view to show the whole office. */
const VIEW_WIDTH = 53;
const VIEW_HEIGHT = 35;
/** Only affects clipping: an orthographic camera has no perspective. */
const DISTANCE = 60;
/** The view centre may move from the middle of the office to its edges. */
export const PAN_LIMIT_X = OFFICE_WIDTH / 2;
export const PAN_LIMIT_Z = OFFICE_DEPTH / 2;
/** The tilt stays between a high view and a low one, never below the floor. */
export const MIN_TILT = MathUtils.degToRad(35);
export const MAX_TILT = MathUtils.degToRad(65);
export const MIN_ZOOM_FACTOR = 0.6;
export const MAX_ZOOM_FACTOR = 6;

const ISOMETRIC_TILT = Math.acos(1 / Math.sqrt(3));
const START_AZIMUTH = Math.PI / 4;
const PAN_STEP = 1.5;
const ROTATE_STEP = Math.PI / 12;
const ZOOM_STEP = 1.15;

/** Pixels per world unit that fit the default view into the given size. */
export function baseZoom(width: number, height: number): number {
  return Math.max(
    Math.min(width / VIEW_WIDTH, height / VIEW_HEIGHT),
    1 / VIEW_WIDTH,
  );
}

/** Keeps the view centre inside the office, moving the camera with it. */
export function limitPan(camera: OrthographicCamera, target: Vector3): void {
  const x = MathUtils.clamp(target.x, -PAN_LIMIT_X, PAN_LIMIT_X);
  const z = MathUtils.clamp(target.z, -PAN_LIMIT_Z, PAN_LIMIT_Z);
  camera.position.x += x - target.x;
  camera.position.z += z - target.z;
  target.x = x;
  target.z = z;
}

/** Keeps the same relative zoom when the available space changes. */
export function resizeZoom(
  camera: OrthographicCamera,
  previousBase: number,
  nextBase: number,
): void {
  camera.zoom *= nextBase / previousBase;
  camera.updateProjectionMatrix();
}

export function resetCamera(
  camera: OrthographicCamera,
  target: Vector3,
  base: number,
): void {
  target.set(0, 0, 0);
  camera.position.setFromSphericalCoords(
    DISTANCE,
    ISOMETRIC_TILT,
    START_AZIMUTH,
  );
  camera.zoom = base;
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}

function rotate(
  camera: OrthographicCamera,
  target: Vector3Like,
  angle: number,
): void {
  const offset = new Vector3().subVectors(camera.position, target);
  const spherical = new Spherical().setFromVector3(offset);
  spherical.theta += angle;
  camera.position.setFromSpherical(spherical).add(target);
  camera.lookAt(target.x, target.y, target.z);
}

function pan(
  camera: OrthographicCamera,
  target: Vector3,
  right: number,
  forward: number,
): void {
  const ahead = new Vector3().subVectors(target, camera.position);
  ahead.setY(0).normalize();
  const side = new Vector3().crossVectors(ahead, camera.up);
  const move = side.multiplyScalar(right).addScaledVector(ahead, forward);
  target.add(move);
  camera.position.add(move);
  limitPan(camera, target);
}

function zoom(camera: OrthographicCamera, base: number, factor: number): void {
  camera.zoom = MathUtils.clamp(
    camera.zoom * factor,
    base * MIN_ZOOM_FACTOR,
    base * MAX_ZOOM_FACTOR,
  );
  camera.updateProjectionMatrix();
}

/** How close the camera gets to somebody it follows, unless it is closer. */
export const FOLLOW_ZOOM_FACTOR = 2.8;
/** Per second. Higher is quicker. */
const FOLLOW_PACE = 5;
/** Metres from which the rest of the way is no longer visible. */
const ARRIVED = 0.005;

/**
 * Brings the camera closer to a place, and keeps the tilt and the rotation.
 * Returns whether it is still on its way.
 */
export function followPlace(
  camera: OrthographicCamera,
  target: Vector3,
  goal: { x: number; z: number; zoom: number },
  /** Undefined for being there at once. */
  seconds?: number,
): boolean {
  const left = { x: goal.x - target.x, z: goal.z - target.z };
  const zoomLeft = goal.zoom / camera.zoom;
  const arrived =
    seconds === undefined ||
    (Math.hypot(left.x, left.z) < ARRIVED && Math.abs(zoomLeft - 1) < 0.001);
  const part = arrived ? 1 : 1 - Math.exp(-FOLLOW_PACE * seconds);
  for (const point of [target, camera.position]) {
    point.x += left.x * part;
    point.z += left.z * part;
  }
  camera.zoom *= zoomLeft ** part;
  camera.updateProjectionMatrix();
  return !arrived;
}

export function applyCameraAction(
  action: CameraAction,
  camera: OrthographicCamera,
  target: Vector3,
  base: number,
): void {
  switch (action) {
    case 'pan-left':
      return pan(camera, target, -PAN_STEP, 0);
    case 'pan-right':
      return pan(camera, target, PAN_STEP, 0);
    case 'pan-up':
      return pan(camera, target, 0, PAN_STEP);
    case 'pan-down':
      return pan(camera, target, 0, -PAN_STEP);
    case 'rotate-left':
      return rotate(camera, target, -ROTATE_STEP);
    case 'rotate-right':
      return rotate(camera, target, ROTATE_STEP);
    case 'zoom-in':
      return zoom(camera, base, ZOOM_STEP);
    case 'zoom-out':
      return zoom(camera, base, 1 / ZOOM_STEP);
    case 'reset':
      return resetCamera(camera, target, base);
  }
}
