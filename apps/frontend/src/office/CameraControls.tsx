import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import type { OrthographicCamera } from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import {
  MAX_TILT,
  MAX_ZOOM_FACTOR,
  MIN_TILT,
  MIN_ZOOM_FACTOR,
  applyCameraAction,
  baseZoom,
  limitPan,
  resetCamera,
  resizeZoom,
} from './camera.ts';
import type { CameraAction } from './cameraActions.ts';

export type CameraActionHandler = (action: CameraAction) => void;

interface CameraControlsProps {
  actionRef: RefObject<CameraActionHandler | null>;
  controlsRef: RefObject<MapControls | null>;
  reducedMotion: boolean;
}

function createControls(camera: OrthographicCamera, element: HTMLElement) {
  const controls = new MapControls(camera, element);
  controls.minPolarAngle = MIN_TILT;
  controls.maxPolarAngle = MAX_TILT;
  return controls;
}

function setBase(controls: MapControls, base: number) {
  controls.minZoom = base * MIN_ZOOM_FACTOR;
  controls.maxZoom = base * MAX_ZOOM_FACTOR;
}

/** Mouse and touch input use MapControls; keys and buttons use actionRef. */
export function CameraControls({
  actionRef,
  controlsRef,
  reducedMotion,
}: CameraControlsProps) {
  const camera = useThree((state) => state.camera) as OrthographicCamera;
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const base = useThree((state) =>
    baseZoom(state.size.width, state.size.height),
  );
  const baseRef = useRef(base);

  useEffect(() => {
    const controls = createControls(camera, element);
    const onChange = () => {
      limitPan(camera, controls.target);
      invalidate();
    };
    resetCamera(camera, controls.target, baseRef.current);
    setBase(controls, baseRef.current);
    controls.addEventListener('change', onChange);
    controlsRef.current = controls;
    actionRef.current = (action) => {
      applyCameraAction(action, camera, controls.target, baseRef.current);
      controls.update();
      invalidate();
    };
    invalidate();
    return () => {
      actionRef.current = null;
      controlsRef.current = null;
      controls.removeEventListener('change', onChange);
      controls.dispose();
    };
  }, [actionRef, controlsRef, camera, element, invalidate]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.enableDamping = !reducedMotion;
    }
  }, [controlsRef, reducedMotion, camera, element]);

  useEffect(() => {
    if (!controlsRef.current || baseRef.current === base) return;
    resizeZoom(camera, baseRef.current, base);
    setBase(controlsRef.current, base);
    baseRef.current = base;
    invalidate();
  }, [controlsRef, base, camera, invalidate]);

  // Continues damping. Frames are only drawn while something changes.
  useFrame(() => {
    controlsRef.current?.update();
  });

  return null;
}
