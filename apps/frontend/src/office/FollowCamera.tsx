import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import type { OrthographicCamera } from 'three';
import type { MapControls } from 'three/addons/controls/MapControls.js';
import { baseZoom, FOLLOW_ZOOM_FACTOR, followPlace } from './camera.ts';
import { OFFICE_DEPTH, OFFICE_WIDTH } from '@office/shared/office/layout.ts';
import type { Staff } from './people/staff.ts';

/** A press that moved further than this, in pixels, moves the camera. */
const CLICK_TOLERANCE = 4;
/** Longer pauses between frames do not count, in seconds. */
const LONGEST_STEP = 0.1;

interface FollowCameraProps {
  followedId: string | null;
  staff: Staff;
  controlsRef: RefObject<MapControls | null>;
  reducedMotion: boolean;
  /** The owner has moved the camera with the mouse, or by touch. */
  onEnd: () => void;
}

/**
 * Keeps an employee in the middle of the view. Must come after the movement of
 * the staff, and before everything that is placed over the picture.
 */
export function FollowCamera({
  followedId,
  staff,
  controlsRef,
  reducedMotion,
  onEnd,
}: FollowCameraProps) {
  const get = useThree((state) => state.get);
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const zoomRef = useRef(FOLLOW_ZOOM_FACTOR);

  useEffect(() => {
    if (!followedId) return;
    const { camera, size } = get();
    zoomRef.current = Math.max(
      camera.zoom / baseZoom(size.width, size.height),
      FOLLOW_ZOOM_FACTOR,
    );
    let start: { x: number; y: number } | undefined;
    const onDown = ({ clientX: x, clientY: y }: PointerEvent) => {
      start = { x, y };
    };
    const onMove = ({ buttons, clientX, clientY }: PointerEvent) => {
      if (!start || buttons === 0) return;
      const moved = Math.hypot(clientX - start.x, clientY - start.y);
      if (moved > CLICK_TOLERANCE) onEnd();
    };
    element.addEventListener('pointerdown', onDown);
    element.addEventListener('pointermove', onMove);
    element.addEventListener('wheel', onEnd, { passive: true });
    invalidate();
    return () => {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('wheel', onEnd);
    };
  }, [followedId, element, get, invalidate, onEnd]);

  useFrame(({ camera, size }, delta) => {
    const target = controlsRef.current?.target;
    const place = followedId && staff.viewOf(followedId)?.place;
    if (!target || !place) return;
    const moving = followPlace(
      camera as OrthographicCamera,
      target,
      {
        x: place.x - OFFICE_WIDTH / 2,
        z: place.z - OFFICE_DEPTH / 2,
        zoom: baseZoom(size.width, size.height) * zoomRef.current,
      },
      reducedMotion ? undefined : Math.min(delta, LONGEST_STEP),
    );
    if (moving) invalidate();
  });

  return null;
}
