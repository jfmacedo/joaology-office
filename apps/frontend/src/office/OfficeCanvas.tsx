import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { WebGLRenderer, type WebGLRendererParameters } from 'three';
import type { MapControls } from 'three/addons/controls/MapControls.js';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.ts';
import type { Placement } from '@office/shared/office/placements.ts';
import { FIXED_ITEMS, STANDARD_LAYOUT } from '@office/shared/office/rules.ts';
import { BuildScene, type NudgeHandler } from './buildMode/BuildScene.tsx';
import { useBuild } from './buildMode/buildStore.ts';
import { CameraControls, type CameraActionHandler } from './CameraControls.tsx';
import { FollowCamera } from './FollowCamera.tsx';
import type { Point, Walker } from './movement.ts';
import { OfficeScene } from './OfficeScene.tsx';
import type { AnimationState } from './people/animation/states.ts';
import { AVATARS } from './people/avatars.ts';
import {
  CeoMovement,
  type ClickHandler,
  type MoveHandler,
  type Rejection,
  type SeatHandler,
} from './people/CeoMovement.tsx';
import { NameTags, NameTagTracker } from './people/NameTag.tsx';
import { Staff } from './people/staff.ts';
import { StaffMovement } from './people/StaffMovement.tsx';
import { QUALITY, type Quality } from './quality.ts';
import { RoomLabels, RoomLabelTracker } from './RoomLabels.tsx';

interface OfficeCanvasProps {
  /** False while another page is shown. Nothing is drawn then. */
  active: boolean;
  /** Colour of the empty space around the office. */
  backdrop: string;
  actionRef: RefObject<CameraActionHandler | null>;
  moveRef: RefObject<MoveHandler | null>;
  seatRef: RefObject<SeatHandler | null>;
  /** Whether the CEO is on a chair, or on the way to it. */
  onSeated: (seated: boolean) => void;
  showGuides: boolean;
  showNames: boolean;
  quality: Quality;
  selectedId: string | null;
  demo: AnimationState;
  lively: boolean;
  onSelect: (personId: string | null) => void;
  /** The employee whom the camera follows. */
  followedId: string | null;
  onFollowEnd: () => void;
  /** Whether the CEO can get where the owner last wanted. */
  onDestination: (reachable: boolean) => void;
  onCharactersFailure: () => void;
  onFailure: () => void;
  /** Clicks then choose and place furniture, and never people or ways. */
  building: boolean;
  nudgeRef: RefObject<NudgeHandler | null>;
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

const ignore = () => undefined;

/** The furniture of the draft without the held item, or undefined if unchanged. */
function useStanding(building: boolean): readonly Placement[] | undefined {
  const { items, held } = useBuild();
  const heldId = held?.item.id;
  const changed =
    building && (heldId !== undefined || items !== STANDARD_LAYOUT);
  return useMemo(
    () =>
      changed
        ? [
            ...FIXED_ITEMS.filter(({ wall }) => !wall),
            ...items
              .filter(({ id }) => id !== heldId)
              .map((item) => ({ ...item, y: 0 })),
          ]
        : undefined,
    [changed, items, heldId],
  );
}

/** Draws again after a pause, because changes during it were not drawn. */
function ResumeDrawing() {
  const frameloop = useThree((state) => state.frameloop);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (frameloop !== 'never') invalidate();
  }, [frameloop, invalidate]);
  return null;
}

export default function OfficeCanvas({
  active,
  backdrop,
  actionRef,
  moveRef,
  seatRef,
  onSeated,
  showGuides,
  showNames,
  quality,
  selectedId,
  demo,
  lively,
  onSelect,
  followedId,
  onFollowEnd,
  onDestination,
  onCharactersFailure,
  onFailure,
  building,
  nudgeRef,
}: OfficeCanvasProps) {
  const standing = useStanding(building);
  const holding = useBuild().held !== null;
  const settings = QUALITY[quality];
  const reducedMotion = usePrefersReducedMotion();
  const controlsRef = useRef<MapControls>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);
  const ceoRef = useRef<Walker>({ ...CEO_START, facing: CEO_START.heading });
  const [staff] = useState(() => new Staff());
  const routeRef = useRef<readonly Point[]>([]);
  const rejectionRef = useRef<Rejection>(null);
  const clickRef = useRef<ClickHandler>(null);
  return (
    <>
      <Canvas
        orthographic
        flat
        shadows="percentage"
        frameloop={active ? 'demand' : 'never'}
        dpr={[1, settings.maxPixelRatio]}
        camera={{ near: 0.1, far: 200 }}
        onPointerMissed={(event) => {
          if (building) return;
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
        <ResumeDrawing />
        <CameraControls
          actionRef={actionRef}
          controlsRef={controlsRef}
          reducedMotion={reducedMotion}
        />
        <CeoMovement
          moveRef={moveRef}
          seatRef={seatRef}
          onSeated={onSeated}
          clickRef={clickRef}
          ceoRef={ceoRef}
          routeRef={routeRef}
          rejectionRef={rejectionRef}
          onDestination={onDestination}
        />
        <StaffMovement staff={staff} ceoRef={ceoRef} demo={demo} />
        <FollowCamera
          followedId={followedId}
          staff={staff}
          controlsRef={controlsRef}
          reducedMotion={reducedMotion}
          onEnd={onFollowEnd}
        />
        <RoomLabelTracker labelsRef={labelsRef} />
        <NameTagTracker
          tagsRef={tagsRef}
          selectedId={selectedId}
          showNames={showNames}
          ceoRef={ceoRef}
          staff={staff}
        />
        <OfficeScene
          backdrop={backdrop}
          showGuides={showGuides}
          settings={settings}
          selectedId={selectedId}
          ceoRef={ceoRef}
          routeRef={routeRef}
          rejectionRef={rejectionRef}
          staff={staff}
          lively={lively}
          onSelect={building ? ignore : onSelect}
          onFailure={onCharactersFailure}
          {...(standing && { standing })}
        >
          {building && (
            <BuildScene detail={settings.detail} nudgeRef={nudgeRef} />
          )}
        </OfficeScene>
      </Canvas>
      <RoomLabels labelsRef={labelsRef} covering={holding} />
      <NameTags
        tagsRef={tagsRef}
        selectedId={selectedId}
        showNames={showNames}
      />
    </>
  );
}
