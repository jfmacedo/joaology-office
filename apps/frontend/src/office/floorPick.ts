import {
  Mesh,
  Plane,
  Vector2,
  Vector3,
  type Object3D,
  Raycaster,
  type Camera,
  type SkinnedMesh,
} from 'three';
import { OFFICE_DEPTH, OFFICE_WIDTH } from '@office/shared/office/layout.ts';
import type { Point } from './movement.ts';

const FLOOR = new Plane(new Vector3(0, 1, 0), 0);
/** Rugs, floor markings and the selection ring are lower than this. */
const FLOOR_LAYERS = 0.06;

/** A press that moved further than this, in pixels, was a camera drag. */
const CLICK_TOLERANCE = 4;

/** Tells clicks from camera drags, also from those that end where they began. */
export function watchDrags(element: HTMLElement) {
  const start = new Vector2();
  const pointer = new Vector2();
  let furthest = 0;
  const onDown = ({ clientX, clientY }: PointerEvent) => {
    start.set(clientX, clientY);
    furthest = 0;
  };
  const onMove = ({ clientX, clientY }: PointerEvent) => {
    furthest = Math.max(
      furthest,
      start.distanceTo(pointer.set(clientX, clientY)),
    );
  };
  element.addEventListener('pointerdown', onDown);
  element.addEventListener('pointermove', onMove);
  return {
    /** Right-clicks are reported as well, as another type of event. */
    isClick: ({ type }: MouseEvent) =>
      type === 'click' && furthest <= CLICK_TOLERANCE,
    stop: () => {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
    },
  };
}

/** The line of sight through a point of the page. */
export function sightAt(
  { clientX, clientY }: MouseEvent,
  element: HTMLElement,
  camera: Camera,
): Raycaster {
  const area = element.getBoundingClientRect();
  camera.updateMatrixWorld();
  const raycaster = new Raycaster();
  raycaster.setFromCamera(
    new Vector2(
      ((clientX - area.left) / area.width) * 2 - 1,
      1 - ((clientY - area.top) / area.height) * 2,
    ),
    camera,
  );
  return raycaster;
}

/** Where a line of sight meets the floor, in office coordinates. */
export function floorPoint({ ray }: Raycaster): Point | null {
  const hit = ray.intersectPlane(FLOOR, new Vector3());
  // The scene has its origin in the middle of the office.
  return hit && { x: hit.x + OFFICE_WIDTH / 2, z: hit.z + OFFICE_DEPTH / 2 };
}

function isSolid(object: Object3D): object is Mesh {
  if (!(object instanceof Mesh) || (object as SkinnedMesh).isSkinnedMesh) {
    return false;
  }
  const materials = [object.material].flat();
  return materials.every(({ transparent }) => !transparent);
}

/**
 * Where furniture or a wall is in front of the floor, or null if nothing is.
 * One can see and click through glass. People receive their own clicks.
 */
export function coveringPoint(
  scene: Object3D,
  raycaster: Raycaster,
): Vector3 | null {
  const solids: Object3D[] = [];
  // Walls facing away from the camera are hidden, and cover nothing.
  scene.traverseVisible((object) => {
    if (isSolid(object)) solids.push(object);
  });
  const [nearest] = raycaster.intersectObjects(solids, false);
  return nearest && nearest.point.y > FLOOR_LAYERS ? nearest.point : null;
}
