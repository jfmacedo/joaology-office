import { useThree } from '@react-three/fiber';
import {
  useLayoutEffect,
  useMemo,
  type ReactNode,
  type RefObject,
} from 'react';
import { Boxes } from './Boxes.tsx';
import { Furniture } from './furniture/Furniture.tsx';
import { createFurnitureBuilder } from './furniture/joined.ts';
import {
  PLACEMENTS,
  type Placement,
} from '@office/shared/office/placements.ts';
import { Signs } from './furniture/Signs.tsx';
import {
  OFFICE_DEPTH,
  OFFICE_WIDTH,
  type Side,
} from '@office/shared/office/layout.ts';
import {
  floorBoxes,
  glassBoxes,
  guideBoxes,
  wallBoxes,
} from './officeBoxes.ts';
import { DRAW_ORDER, PANE_MATERIAL } from './materials.ts';
import type { Point } from './movement.ts';
import {
  DestinationMarker,
  RejectionMarker,
  type Rejection,
} from './people/CeoMovement.tsx';
import { Characters, type CharactersProps } from './people/Characters.tsx';
import type { QualitySettings } from './quality.ts';
import { ViewedFrom } from './ViewedFrom.tsx';
import { Views } from './Views.tsx';
import { OPPOSITE } from '@office/shared/office/walls.ts';

const SIDES: readonly Side[] = ['north', 'south', 'east', 'west'];
const FLOOR = floorBoxes();
const FRONTS = glassBoxes();
const GUIDES = guideBoxes();
const SHELL = SIDES.map((side) => ({
  side,
  boxes: wallBoxes(side),
}));
const STANDING = PLACEMENTS.filter(({ wall }) => !wall);
const MOUNTED = SIDES.map((wall) => ({
  wall,
  items: PLACEMENTS.filter((placement) => placement.wall === wall),
})).filter(({ items }) => items.length > 0);

/** Softness of shadow edges for a shadow picture of 2048 pixels. */
const SHADOW_SOFTNESS = 3.5;

/**
 * The office itself never moves, so its shadows are drawn once and again only
 * when walls appear or disappear. Characters have simple shadows of their own.
 */
function useStillShadows({ shadowSize }: QualitySettings, furniture: object) {
  const get = useThree((state) => state.get);
  useLayoutEffect(() => {
    const { gl, invalidate } = get();
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [get, shadowSize, furniture]);
}

interface OfficeSceneProps extends Omit<CharactersProps, 'detail'> {
  /** Colour of the empty space around the office. */
  backdrop: string;
  showGuides: boolean;
  settings: QualitySettings;
  routeRef: RefObject<readonly Point[]>;
  rejectionRef: RefObject<Rejection | null>;
  /** The furniture that stands in the office. In Build Mode it changes. */
  standing?: readonly Placement[];
  /** Drawn only in Build Mode. */
  children?: ReactNode;
}

/** The building, its furniture and the team. Guides are optional. */
export function OfficeScene({
  backdrop,
  showGuides,
  settings,
  routeRef,
  rejectionRef,
  standing = STANDING,
  children,
  ...people
}: OfficeSceneProps) {
  const { detail, shadowSize, signScale } = settings;
  const build = useMemo(() => createFurnitureBuilder(detail), [detail]);
  const furniture = useMemo(() => build(standing), [build, standing]);
  const mounted = useMemo(
    () => MOUNTED.map(({ wall, items }) => ({ wall, meshes: build(items) })),
    [build],
  );
  useStillShadows(settings, furniture);
  return (
    <>
      <color attach="background" args={[backdrop]} />
      <hemisphereLight args={['#fff8ee', '#c9b8a4', 1.95]} />
      <directionalLight
        key={shadowSize}
        castShadow
        color="#fff1dc"
        intensity={1.45}
        position={[-17, 34, 20]}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-normalBias={0.05}
        shadow-bias={-0.0008}
        shadow-radius={(SHADOW_SOFTNESS * shadowSize) / 2048}
        shadow-intensity={0.72}
      >
        <orthographicCamera
          attach="shadow-camera"
          args={[-28, 28, 28, -28, 1, 90]}
        />
      </directionalLight>
      <RejectionMarker rejectionRef={rejectionRef} />
      {/* Moves the plan's north-west origin so the office is centred. */}
      <group position={[-OFFICE_WIDTH / 2, 0, -OFFICE_DEPTH / 2]}>
        <Boxes boxes={FLOOR} receiveShadow renderOrder={DRAW_ORDER.floor} />
        {showGuides && (
          <Boxes boxes={GUIDES} receiveShadow renderOrder={DRAW_ORDER.floor} />
        )}
        <Furniture meshes={furniture} />
        <Signs scale={signScale} />
        <Views />
        {mounted.map(({ wall, meshes }) => (
          // Decoration is seen from inside the room, facing its wall.
          <ViewedFrom key={wall} side={OPPOSITE[wall]}>
            <Furniture meshes={meshes} />
          </ViewedFrom>
        ))}
        {SHELL.map(({ side, boxes }) => (
          <ViewedFrom key={side} side={side}>
            <Boxes boxes={boxes} castShadow receiveShadow />
          </ViewedFrom>
        ))}
        {children}
        <DestinationMarker routeRef={routeRef} />
        <Characters detail={detail} {...people} />
        <Boxes boxes={FRONTS.frames} castShadow receiveShadow />
        <Boxes
          boxes={FRONTS.glass}
          material={PANE_MATERIAL}
          renderOrder={DRAW_ORDER.glass}
        />
      </group>
    </>
  );
}
