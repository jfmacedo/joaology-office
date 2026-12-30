import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import {
  BufferAttribute,
  CircleGeometry,
  Raycaster,
  RingGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Mesh,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floorPoint, isFloorCovered } from '../floorPick.ts';
import { DRAW_ORDER, FURNITURE_MATERIALS } from '../materials.ts';
import {
  followRoute,
  isActive,
  isMoving,
  walk,
  type Point,
  type Walker,
} from '../movement.ts';
import { NO_MOVEMENT, type MovementInput } from '../movementKeys.ts';
import { planRoute } from '../walkable.ts';

export type MoveHandler = (input: MovementInput) => void;
export type ClickHandler = (event: MouseEvent) => void;

/** A press that moved further than this, in pixels, was a camera drag. */
const CLICK_TOLERANCE = 4;

interface CeoMovementProps {
  moveRef: RefObject<MoveHandler | null>;
  /** Receives clicks that hit nobody. */
  clickRef: RefObject<ClickHandler | null>;
  ceoRef: RefObject<Walker>;
  /** The points still to walk through. Empty when not walking to a place. */
  routeRef: RefObject<readonly Point[]>;
}

const view = new Vector3();

/**
 * Moves the CEO while keys are held, or to a clicked place. Must come after the camera controls and
 * before everything that shows where the CEO is.
 */
export function CeoMovement({
  moveRef,
  clickRef,
  ceoRef,
  routeRef,
}: CeoMovementProps) {
  const get = useThree((state) => state.get);
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const inputRef = useRef(NO_MOVEMENT);
  const activeRef = useRef(false);

  useEffect(() => {
    moveRef.current = (input) => {
      inputRef.current = input;
      if (isMoving(input)) routeRef.current = [];
      invalidate();
    };
    return () => {
      moveRef.current = null;
    };
  }, [moveRef, routeRef, invalidate]);

  useEffect(() => {
    const start = new Vector2();
    const pointer = new Vector2();
    // A drag that ends where it began still counts as a drag.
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
    clickRef.current = (event) => {
      // Right-clicks are reported as well.
      if (event.type !== 'click' || furthest > CLICK_TOLERANCE) return;
      const { camera, scene } = get();
      const area = element.getBoundingClientRect();
      pointer.set(
        ((event.clientX - area.left) / area.width) * 2 - 1,
        1 - ((event.clientY - area.top) / area.height) * 2,
      );
      camera.updateMatrixWorld();
      const raycaster = new Raycaster();
      raycaster.setFromCamera(pointer, camera);
      const destination = floorPoint(raycaster);
      const route = destination && planRoute(ceoRef.current, destination);
      // An invalid click changes nothing, not even a walk under way.
      if (!route || isFloorCovered(scene, raycaster)) return;
      routeRef.current = route;
      invalidate();
    };
    return () => {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      clickRef.current = null;
    };
  }, [clickRef, ceoRef, routeRef, element, get, invalidate]);

  useFrame(({ camera }, delta) => {
    const input = inputRef.current;
    // Keys always win, also when they were held before the click.
    if (isMoving(input)) routeRef.current = [];
    if (!isActive(ceoRef.current, input, routeRef.current)) {
      activeRef.current = false;
      return;
    }
    // Nothing is drawn while the office is still, so the first frame's time
    // includes the whole pause before it.
    const elapsed = activeRef.current ? delta : 0;
    activeRef.current = true;
    if (routeRef.current.length > 0) {
      const next = followRoute(ceoRef.current, routeRef.current, elapsed);
      ceoRef.current = next.walker;
      routeRef.current = next.route;
    } else {
      camera.getWorldDirection(view);
      ceoRef.current = walk(ceoRef.current, input, view, elapsed);
    }
    invalidate();
  });

  return null;
}

/** Above rugs, shadows and navigation guides. */
const MARKER_HEIGHT = 0.054;

function tinted(
  geometry: BufferGeometry,
  colour: readonly [r: number, g: number, b: number, a: number],
) {
  const { count } = geometry.getAttribute('position');
  const colours = Array.from({ length: count }, () => colour).flat();
  return geometry.setAttribute(
    'color',
    new BufferAttribute(new Float32Array(colours), 4),
  );
}

/** A light ring with a dark edge, so it shows on every floor. */
const MARKER = mergeGeometries([
  tinted(new CircleGeometry(0.32, 40), [0.03, 0.09, 0.05, 0.45]),
  tinted(new RingGeometry(0.21, 0.28, 40), [1, 0.96, 0.86, 0.9]),
  tinted(new CircleGeometry(0.06, 20), [1, 0.96, 0.86, 0.9]),
]).rotateX(-Math.PI / 2);

/** Marks where the CEO is walking to. Must come after the movement. */
export function DestinationMarker({
  routeRef,
}: Pick<CeoMovementProps, 'routeRef'>) {
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const destination = routeRef.current.at(-1);
    mesh.visible = destination !== undefined;
    if (destination) {
      mesh.position.set(destination.x, MARKER_HEIGHT, destination.z);
    }
  });
  return (
    <mesh
      ref={ref}
      visible={false}
      geometry={MARKER}
      material={FURNITURE_MATERIALS.halo}
      renderOrder={DRAW_ORDER.halo}
    />
  );
}
