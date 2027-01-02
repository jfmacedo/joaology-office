import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  CircleGeometry,
  CylinderGeometry,
  MathUtils,
  Matrix4,
  RingGeometry,
  type Group,
  type InstancedMesh,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Detail } from '../furniture/geometry.ts';
import { DRAW_ORDER, FURNITURE_MATERIALS } from '../materials.ts';
import { WALK_SPEED, type Walker } from '../movement.ts';
import type { StandingPlace } from '@office/shared/office/workstations.ts';
import { Animator } from './animation/animator.ts';
import { currentState } from './animation/states.ts';
import { AVATARS, type Avatar } from './avatars.ts';
import {
  disposeCharacters,
  loadCharacters,
  type CharacterModel,
} from './models.ts';
import { createShadowGeometry } from './shadow.ts';
import { SIT_FROM, type Staff } from './staff.ts';
import { tinted } from './tinted.ts';

/** Screen pixels per metre from which the detailed bodies are worth it. */
const DETAIL_FROM = 55;
/** Above rugs, which are up to 4.2 cm thick. */
const SHADOW_HEIGHT = 0.046;
/** A click counts if the mouse moved no further than this, in pixels. */
const CLICK_TOLERANCE = 4;
/** Moving further than this between two frames is not walking, in metres. */
const JUMP = 1;
/** Slower than this, someone is standing against an obstacle, in m/s. */
const SLOWEST_WALK = 0.15;
/** Longer pauses between frames do not count, in seconds. */
const LONGEST_STEP = 0.1;
/** Milliseconds between frames while people only breathe and look around. */
const IDLE_INTERVAL = 25;

/** Slightly larger than a person, so small figures are easy to click. */
const TARGET = new CylinderGeometry(0.42, 0.42, 1.9, 8).translate(0, 0.95, 0);
/** The accent of the interface, with a light edge that shows on dark floors. */
const PURPLE = [0.26, 0.11, 0.92] as const;
const SELECTION = mergeGeometries([
  tinted(new CircleGeometry(0.46, 48), [...PURPLE, 0.2]),
  tinted(new RingGeometry(0.46, 0.52, 48), [...PURPLE, 0.95]),
  tinted(new RingGeometry(0.52, 0.54, 48), [1, 1, 1, 0.75]),
]).rotateX(-Math.PI / 2);
const SHADOW = createShadowGeometry();

export interface CharactersProps {
  detail: Detail;
  selectedId: string | null;
  /** Where the CEO is now. */
  ceoRef: RefObject<Walker>;
  /** Where the employees are, and what they show. */
  staff: Staff;
  /** Whether people move while they stay in place. */
  lively: boolean;
  onSelect: (personId: string) => void;
  onFailure: () => void;
}

/** The whole team. The office is usable while they load, or without them. */
export function Characters({
  detail,
  selectedId,
  ceoRef,
  staff,
  lively,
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
      {lively && <IdleTicker />}
      <Shadows ceoRef={ceoRef} staff={staff} />
      {present.map(({ avatar, model }, index) => (
        <Character
          key={model.root.uuid}
          avatar={avatar}
          model={model}
          detail={detail}
          selected={avatar.personId === selectedId}
          ceoRef={ceoRef}
          staff={staff}
          lively={lively}
          seed={index / present.length}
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
  ceoRef: RefObject<Walker>;
  staff: Staff;
  lively: boolean;
  /** Between 0 and 1, different for everyone. */
  seed: number;
  onSelect: (personId: string) => void;
}

/** Keeps drawing, but no more often than quiet movements need. */
function IdleTicker() {
  const invalidate = useThree((state) => state.invalidate);
  const timerRef = useRef<number>(undefined);
  useEffect(() => {
    invalidate();
    return () => {
      window.clearTimeout(timerRef.current);
    };
  }, [invalidate]);
  useFrame(() => {
    // Frames drawn for another reason count as well.
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(invalidate, IDLE_INTERVAL);
  });
  return null;
}

function Character({
  avatar,
  model,
  detail,
  selected,
  ceoRef,
  staff,
  lively,
  seed,
  onSelect,
}: CharacterProps) {
  const { personId } = avatar;
  const element = useThree((state) => state.gl.domElement);
  const modelRef = useRef(model);
  const groupRef = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  const animatorRef = useRef<Animator>(null);
  const lastRef = useRef<StandingPlace>(undefined);
  useEffect(() => {
    const animator = new Animator(model.root, model.rig, seed);
    animatorRef.current = animator;
    invalidate();
    return () => {
      animatorRef.current = null;
      animator.dispose();
    };
  }, [model, seed, invalidate]);
  useEffect(() => {
    invalidate();
  }, [lively, invalidate]);
  useFrame(({ camera, viewport }, delta) => {
    // Only the CEO has none, and moves by the owner's hand.
    const view = staff.viewOf(personId);
    const place = view?.place ?? ceoRef.current;
    const { x, z, heading } = place;
    groupRef.current?.position.set(x, 0, z);
    const animator = animatorRef.current;
    if (animator) {
      const last = lastRef.current ?? place;
      const covered = Math.hypot(x - last.x, z - last.z);
      const jumped = view?.jumped ?? covered > JUMP;
      const seconds = Math.min(delta, LONGEST_STEP);
      const moving = covered > SLOWEST_WALK * seconds && !jumped;
      const shown =
        view?.animation ??
        ((ceoRef.current.seated ?? 0) >= SIT_FROM
          ? 'sitting'
          : currentState(moving));
      // In the preview people walk without getting anywhere.
      const onTheSpot = shown === 'walking' && !moving && lively;
      animator.play(shown, jumped);
      animator.update(
        seconds,
        onTheSpot ? WALK_SPEED * seconds : moving ? covered : 0,
        !lively,
      );
      lastRef.current = place;
      if (moving || animator.changing) invalidate();
    }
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
          geometry={SELECTION}
          material={FURNITURE_MATERIALS.halo}
          position-y={SHADOW_HEIGHT + 0.006}
          renderOrder={DRAW_ORDER.halo}
        />
      )}
    </group>
  );
}

const matrix = new Matrix4();

/** One soft shadow each, drawn together. */
function Shadows({ ceoRef, staff }: Pick<CharactersProps, 'ceoRef' | 'staff'>) {
  const ref = useRef<InstancedMesh>(null);
  const drawnRef = useRef<{ ceo: StandingPlace; revision: number }>(null);
  useFrame(() => {
    const mesh = ref.current;
    const ceo = ceoRef.current;
    const { revision } = staff;
    const drawn = drawnRef.current;
    if (!mesh || (drawn?.ceo === ceo && drawn.revision === revision)) return;
    AVATARS.forEach(({ personId }, index) => {
      const { x, z } = staff.viewOf(personId)?.place ?? ceo;
      mesh.setMatrixAt(index, matrix.makeTranslation(x, SHADOW_HEIGHT, z));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    drawnRef.current = { ceo, revision };
  });
  return (
    <instancedMesh
      ref={ref}
      args={[SHADOW, FURNITURE_MATERIALS.halo, AVATARS.length]}
      renderOrder={DRAW_ORDER.halo}
    />
  );
}
