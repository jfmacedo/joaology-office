import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  CylinderGeometry,
  MathUtils,
  Matrix4,
  RingGeometry,
  type Group,
  type InstancedMesh,
} from 'three';
import type { Detail } from '../furniture/geometry.ts';
import { DRAW_ORDER, FURNITURE_MATERIALS } from '../materials.ts';
import type { StandingPlace } from '../workstations.ts';
import { AVATARS, currentPlace, type Avatar } from './avatars.ts';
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
  /** Where the CEO is now. */
  ceoRef: RefObject<StandingPlace>;
  onSelect: (personId: string) => void;
  onFailure: () => void;
}

/** The whole team. The office is usable while they load, or without them. */
export function Characters({
  detail,
  selectedId,
  ceoRef,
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
      <Shadows ceoRef={ceoRef} />
      {present.map(({ avatar, model }) => (
        <Character
          key={model.root.uuid}
          avatar={avatar}
          model={model}
          detail={detail}
          selected={avatar.personId === selectedId}
          ceoRef={ceoRef}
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
  ceoRef: RefObject<StandingPlace>;
  onSelect: (personId: string) => void;
}

function Character({
  avatar,
  model,
  detail,
  selected,
  ceoRef,
  onSelect,
}: CharacterProps) {
  const { accent, personId } = avatar;
  const element = useThree((state) => state.gl.domElement);
  const modelRef = useRef(model);
  const groupRef = useRef<Group>(null);
  useFrame(({ camera, viewport, invalidate }) => {
    const { x, z, heading } = currentPlace(avatar, ceoRef.current);
    groupRef.current?.position.set(x, 0, z);
    modelRef.current.root.rotation.y = MathUtils.degToRad(heading);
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
    <group ref={groupRef}>
      <primitive object={model.root} />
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

const matrix = new Matrix4();

/** One soft shadow each, drawn together. */
function Shadows({ ceoRef }: Pick<CharactersProps, 'ceoRef'>) {
  const ref = useRef<InstancedMesh>(null);
  const drawnRef = useRef<StandingPlace>(null);
  useFrame(() => {
    const mesh = ref.current;
    const ceo = ceoRef.current;
    if (!mesh || drawnRef.current === ceo) return;
    AVATARS.forEach((avatar, index) => {
      const { x, z } = currentPlace(avatar, ceo);
      mesh.setMatrixAt(index, matrix.makeTranslation(x, SHADOW_HEIGHT, z));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    drawnRef.current = ceo;
  });
  return (
    <instancedMesh
      ref={ref}
      args={[SHADOW, FURNITURE_MATERIALS.halo, AVATARS.length]}
      renderOrder={DRAW_ORDER.halo}
    />
  );
}
