import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CylinderGeometry,
  MathUtils,
  Matrix4,
  RingGeometry,
  type InstancedMesh,
} from 'three';
import type { Detail } from '../furniture/geometry.ts';
import { DRAW_ORDER, FURNITURE_MATERIALS } from '../materials.ts';
import { AVATARS, type Avatar } from './avatars.ts';
import {
  disposeCharacters,
  loadCharacters,
  type CharacterModel,
} from './models.ts';
import { createShadowGeometry } from './shadow.ts';

/** Screen pixels per metre from which the detailed bodies are worth it. */
const DETAIL_FROM = 55;
/** Above rugs, which are up to 4.2 cm thick. */
const SHADOW_HEIGHT = 0.046;
/** A click counts if the mouse moved no further than this, in pixels. */
const CLICK_TOLERANCE = 4;

/** Slightly larger than a person, so small figures are easy to click. */
const TARGET = new CylinderGeometry(0.42, 0.42, 1.9, 8).translate(0, 0.95, 0);
const RING = new RingGeometry(0.44, 0.52, 48).rotateX(-Math.PI / 2);
const SHADOW = createShadowGeometry();

export interface CharactersProps {
  detail: Detail;
  selectedId: string | null;
  onSelect: (personId: string) => void;
  onFailure: () => void;
}

/** The whole team. The office is usable while they load, or without them. */
export function Characters({
  detail,
  selectedId,
  onSelect,
  onFailure,
}: CharactersProps) {
  const [models, setModels] = useState<Map<string, CharacterModel>>();
  useEffect(() => {
    let active = true;
    let loaded: Map<string, CharacterModel> | undefined;
    loadCharacters(AVATARS.map(({ model }) => model)).then(
      (result) => {
        loaded = result;
        if (active) setModels(result);
        else disposeCharacters(result);
      },
      () => {
        if (active) onFailure();
      },
    );
    return () => {
      active = false;
      if (loaded) disposeCharacters(loaded);
    };
  }, [onFailure]);
  const present = useMemo(
    () =>
      AVATARS.flatMap((avatar) => {
        const model = models?.get(avatar.model);
        return model ? [{ avatar, model }] : [];
      }),
    [models],
  );
  if (present.length === 0) return null;
  return (
    <>
      <Shadows />
      {present.map(({ avatar, model }) => (
        <Character
          key={model.root.uuid}
          avatar={avatar}
          model={model}
          detail={detail}
          selected={avatar.personId === selectedId}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}

interface CharacterProps {
  avatar: Avatar;
  model: CharacterModel;
  detail: Detail;
  selected: boolean;
  onSelect: (personId: string) => void;
}

function Character({
  avatar,
  model,
  detail,
  selected,
  onSelect,
}: CharacterProps) {
  const { place, accent, personId } = avatar;
  const element = useThree((state) => state.gl.domElement);
  const modelRef = useRef(model);
  useFrame(({ camera, viewport, invalidate }) => {
    const { full, simple, detailReady, prepareDetail } = modelRef.current;
    const close = camera.zoom * viewport.dpr >= DETAIL_FROM;
    const wanted = detail === 'full' && close;
    if (wanted && !detailReady) {
      // The simple body stays until then, or for good if this fails.
      prepareDetail?.().then(
        () => {
          invalidate();
        },
        () => undefined,
      );
    }
    full.visible = wanted && detailReady;
    simple.visible = !full.visible;
  });
  const setCursor = (cursor: string) => {
    element.style.setProperty('cursor', cursor);
  };
  return (
    <group position={[place.x, 0, place.z]}>
      <primitive
        object={model.root}
        rotation-y={MathUtils.degToRad(place.heading)}
      />
      {/* Never drawn: a simple form is much quicker to test than a body. */}
      <mesh
        geometry={TARGET}
        visible={false}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          if (event.delta > CLICK_TOLERANCE) return;
          event.stopPropagation();
          onSelect(personId);
        }}
        onPointerOver={() => {
          setCursor('pointer');
        }}
        onPointerOut={() => {
          setCursor('');
        }}
      />
      {selected && (
        <mesh
          geometry={RING}
          position-y={SHADOW_HEIGHT + 0.006}
          renderOrder={DRAW_ORDER.halo}
        >
          <meshBasicMaterial color={accent} />
        </mesh>
      )}
    </group>
  );
}

/** One soft shadow each, drawn together. */
function Shadows() {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new Matrix4();
    AVATARS.forEach(({ place }, index) => {
      matrix.makeTranslation(place.x, SHADOW_HEIGHT, place.z);
      mesh.setMatrixAt(index, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh
      ref={ref}
      args={[SHADOW, FURNITURE_MATERIALS.halo, AVATARS.length]}
      renderOrder={DRAW_ORDER.halo}
    />
  );
}
