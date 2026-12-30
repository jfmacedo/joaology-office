import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { WebGLRenderer, type WebGLRendererParameters } from 'three';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.ts';
import { CameraControls, type CameraActionHandler } from './CameraControls.tsx';
import type { Point, Walker } from './movement.ts';
import { OfficeScene } from './OfficeScene.tsx';
import type { AnimationState } from './people/animation/states.ts';
import { AVATARS } from './people/avatars.ts';
import {
  CeoMovement,
  type ClickHandler,
  type MoveHandler,
  type Rejection,
} from './people/CeoMovement.tsx';
import { NameTag, NameTagTracker } from './people/NameTag.tsx';
import { QUALITY, type Quality } from './quality.ts';
import { RoomLabels, RoomLabelTracker } from './RoomLabels.tsx';

interface OfficeCanvasProps {
  actionRef: RefObject<CameraActionHandler | null>;
  moveRef: RefObject<MoveHandler | null>;
  showGuides: boolean;
  quality: Quality;
  selectedId: string | null;
  demo: AnimationState;
  lively: boolean;
  onSelect: (personId: string | null) => void;
  /** Whether the CEO can get where the owner last wanted. */
  onDestination: (reachable: boolean) => void;
  onCharactersFailure: () => void;
  onFailure: () => void;
}

const CEO_START = AVATARS.find((avatar) => avatar.controlledByOwner)!.place;

/** Reports a graphics context lost while the scene is in use. */
function ContextLossMonitor({
  onFailure,
}: Pick<OfficeCanvasProps, 'onFailure'>) {
  const element = useThree((state) => state.gl.domElement);
  useEffect(() => {
    element.addEventListener('webglcontextlost', onFailure);
    return () => {
      element.removeEventListener('webglcontextlost', onFailure);
    };
  }, [element, onFailure]);
  return null;
}

export default function OfficeCanvas({
  actionRef,
  moveRef,
  showGuides,
  quality,
  selectedId,
  demo,
  lively,
  onSelect,
  onDestination,
  onCharactersFailure,
  onFailure,
}: OfficeCanvasProps) {
  const settings = QUALITY[quality];
  const reducedMotion = usePrefersReducedMotion();
  const labelsRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const ceoRef = useRef<Walker>({ ...CEO_START, facing: CEO_START.heading });
  const routeRef = useRef<readonly Point[]>([]);
  const rejectionRef = useRef<Rejection>(null);
  const clickRef = useRef<ClickHandler>(null);
  return (
    <>
      <Canvas
        orthographic
        flat
        shadows="percentage"
        frameloop="demand"
        dpr={[1, settings.maxPixelRatio]}
        camera={{ near: 0.1, far: 200 }}
        onPointerMissed={(event) => {
          onSelect(null);
          clickRef.current?.(event);
        }}
        gl={(defaults) => {
          try {
            return new WebGLRenderer({
              ...(defaults as WebGLRendererParameters),
              antialias: true,
              powerPreference: 'high-performance',
            });
          } catch (error) {
            onFailure();
            throw error;
          }
        }}
      >
        <ContextLossMonitor onFailure={onFailure} />
        <CameraControls actionRef={actionRef} reducedMotion={reducedMotion} />
        <RoomLabelTracker labelsRef={labelsRef} />
        <CeoMovement
          moveRef={moveRef}
          clickRef={clickRef}
          ceoRef={ceoRef}
          routeRef={routeRef}
          rejectionRef={rejectionRef}
          onDestination={onDestination}
        />
        <NameTagTracker
          tagRef={tagRef}
          selectedId={selectedId}
          ceoRef={ceoRef}
          demo={demo}
        />
        <OfficeScene
          showGuides={showGuides}
          settings={settings}
          selectedId={selectedId}
          ceoRef={ceoRef}
          routeRef={routeRef}
          rejectionRef={rejectionRef}
          demo={demo}
          lively={lively}
          onSelect={onSelect}
          onFailure={onCharactersFailure}
        />
      </Canvas>
      <RoomLabels labelsRef={labelsRef} />
      <NameTag tagRef={tagRef} selectedId={selectedId} />
    </>
  );
}
