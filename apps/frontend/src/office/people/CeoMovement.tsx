import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  CircleGeometry,
  Raycaster,
  RingGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  MathUtils,
  type Mesh,
  type MeshBasicMaterial,
  PlaneGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CeoSeat } from '../ceoSeat.ts';
import { coveringPoint, floorPoint } from '../floorPick.ts';
import { OFFICE_DEPTH, OFFICE_WIDTH } from '@office/shared/office/layout.ts';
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
import {
  isRouteClear,
  moveInOffice,
  OFFICE_SPACE,
  planRoute,
  preparePathfinding,
} from '../walkable.ts';
import type { StandingPlace } from '@office/shared/office/workstations.ts';
import { tinted } from './tinted.ts';

export type MoveHandler = (input: MovementInput) => void;
/** Without a chair, the CEO gets up. */
export type SeatHandler = (seat: StandingPlace | undefined) => void;
export type ClickHandler = (event: MouseEvent) => void;

/** A click on a place nobody can walk to, marked for a moment. */
export interface Rejection {
  point: Vector3;
  /** Seconds left to show it. */
  left: number;
}

/** Seconds for which a rejected click is marked. */
const REJECTION_TIME = 0.9;
/** Seconds for which it fades at the end. */
const REJECTION_FADE = 0.5;

/** A press that moved further than this, in pixels, was a camera drag. */
const CLICK_TOLERANCE = 4;

interface CeoMovementProps {
  moveRef: RefObject<MoveHandler | null>;
  seatRef: RefObject<SeatHandler | null>;
  /** Whether the CEO is on a chair, or on the way to it. */
  onSeated: (seated: boolean) => void;
  /** Receives clicks that hit nobody. */
  clickRef: RefObject<ClickHandler | null>;
  ceoRef: RefObject<Walker>;
  /** The points still to walk through. Empty when not walking to a place. */
  routeRef: RefObject<readonly Point[]>;
  rejectionRef: RefObject<Rejection | null>;
  /** Whether the CEO can get where the owner last wanted. */
  onDestination: (reachable: boolean) => void;
}

const view = new Vector3();

/**
 * Moves the CEO while keys are held, or to a clicked place, around everything
 * in the way. Must come after the camera controls and before everything that
 * shows where the CEO is.
 */
export function CeoMovement({
  moveRef,
  seatRef,
  onSeated,
  clickRef,
  ceoRef,
  routeRef,
  rejectionRef,
  onDestination,
}: CeoMovementProps) {
  const get = useThree((state) => state.get);
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const [seat] = useState(() => new CeoSeat());
  const inputRef = useRef(NO_MOVEMENT);
  const activeRef = useRef(false);
  /** The state of the office for which the current route was checked. */
  const revisionRef = useRef(OFFICE_SPACE.revision);

  useEffect(() => {
    // Not while loading, and still well before anyone can click.
    const timer = window.setTimeout(preparePathfinding);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    moveRef.current = (input) => {
      inputRef.current = input;
      if (isMoving(input)) {
        routeRef.current = [];
        onDestination(true);
      }
      invalidate();
    };
    return () => {
      moveRef.current = null;
    };
  }, [moveRef, routeRef, onDestination, invalidate]);

  useEffect(() => {
    seatRef.current = (to) => {
      routeRef.current = [];
      const reachable = to
        ? seat.sit(ceoRef.current, to)
        : seat.leave(ceoRef.current);
      onDestination(reachable);
      if (reachable) onSeated(to !== undefined);
      invalidate();
    };
    return () => {
      seatRef.current = null;
    };
  }, [seat, seatRef, ceoRef, routeRef, onDestination, onSeated, invalidate]);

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
      if (!destination) return;
      const covered = coveringPoint(scene, raycaster);
      const { x, z } = destination;
      const outside = x < 0 || z < 0 || x > OFFICE_WIDTH || z > OFFICE_DEPTH;
      if (outside && !covered) return;
      const { seated } = ceoRef.current;
      // From a chair, getting up is a part of the way.
      const route = covered
        ? null
        : seated
          ? seat.leave(ceoRef.current, destination)
            ? []
            : null
          : planRoute(ceoRef.current, destination);
      if (route) {
        if (!seated) seat.leave(ceoRef.current);
        onSeated(false);
        routeRef.current = route;
        revisionRef.current = OFFICE_SPACE.revision;
      }
      // An invalid click is only marked. A walk under way goes on.
      rejectionRef.current = route
        ? null
        : {
            point:
              covered ??
              new Vector3(x - OFFICE_WIDTH / 2, 0, z - OFFICE_DEPTH / 2),
            left: REJECTION_TIME,
          };
      onDestination(route !== null);
      invalidate();
    };
    return () => {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      clickRef.current = null;
    };
  }, [
    clickRef,
    ceoRef,
    routeRef,
    rejectionRef,
    onDestination,
    onSeated,
    seat,
    element,
    get,
    invalidate,
  ]);

  useFrame(({ camera }, delta) => {
    const input = inputRef.current;
    // Keys always win, also when they were held before the click.
    if (isMoving(input)) {
      routeRef.current = [];
      if (seat.active || seat.sits) {
        if (seat.leave(ceoRef.current)) onSeated(false);
      }
    }
    if (seat.active) {
      const elapsed = activeRef.current ? delta : 0;
      activeRef.current = true;
      ceoRef.current = seat.update(ceoRef.current, elapsed);
      // Somebody has blocked the way for too long.
      if (!seat.active && !seat.sits) onSeated(false);
      invalidate();
      return;
    }
    if (!isActive(ceoRef.current, input, routeRef.current)) {
      activeRef.current = false;
      return;
    }
    // Nothing is drawn while the office is still, so the first frame's time
    // includes the whole pause before it.
    const elapsed = activeRef.current ? delta : 0;
    activeRef.current = true;
    const destination = routeRef.current.at(-1);
    if (destination && revisionRef.current !== OFFICE_SPACE.revision) {
      // Somebody moved. A new way is only needed if they are on this one.
      revisionRef.current = OFFICE_SPACE.revision;
      if (!isRouteClear(ceoRef.current, routeRef.current)) {
        routeRef.current = planRoute(ceoRef.current, destination) ?? [];
        if (routeRef.current.length === 0) onDestination(false);
      }
    }
    if (routeRef.current.length > 0) {
      const next = followRoute(ceoRef.current, routeRef.current, elapsed);
      ceoRef.current = next.walker;
      routeRef.current = next.route;
    } else {
      camera.getWorldDirection(view);
      ceoRef.current = walk(ceoRef.current, input, view, elapsed, moveInOffice);
    }
    invalidate();
  });

  return null;
}

/** Above rugs, shadows and navigation guides. */
const MARKER_HEIGHT = 0.054;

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

/** A small cross, drawn over whatever was clicked. */
const REJECTED = mergeGeometries(
  [Math.PI / 4, -Math.PI / 4].map((turn) =>
    new PlaneGeometry(0.55, 0.1).rotateX(-Math.PI / 2).rotateY(turn),
  ),
);

/** Marks a click where nobody can walk to, and fades. */
export function RejectionMarker({
  rejectionRef,
}: Pick<CeoMovementProps, 'rejectionRef'>) {
  const ref = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null);
  const shownRef = useRef<Rejection>(null);
  useFrame(({ invalidate }, delta) => {
    const mesh = ref.current;
    const rejection = rejectionRef.current;
    if (!mesh) return;
    mesh.visible = rejection !== null;
    if (!rejection) return;
    // The first frame's time includes the pause before the click.
    if (shownRef.current === rejection) rejection.left -= Math.min(delta, 0.1);
    shownRef.current = rejection;
    mesh.position.copy(rejection.point);
    mesh.position.y += MARKER_HEIGHT;
    mesh.material.opacity =
      MathUtils.clamp(rejection.left / REJECTION_FADE, 0, 1) * 0.9;
    if (rejection.left <= 0) rejectionRef.current = null;
    invalidate();
  });
  return (
    <mesh
      ref={ref}
      visible={false}
      geometry={REJECTED}
      renderOrder={DRAW_ORDER.halo + 1}
    >
      <meshBasicMaterial color="#b3402e" transparent depthTest={false} />
    </mesh>
  );
}
