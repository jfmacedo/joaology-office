import { factsOf, type Size } from '@office/shared/office/furniture.ts';
import type { Rect } from '@office/shared/office/layout.ts';
import { placedArea } from '@office/shared/office/placements.ts';
import {
  FIXED_ITEMS,
  fixedReason,
  type LayoutItem,
} from '@office/shared/office/rules.ts';
import { OPPOSITE } from '@office/shared/office/walls.ts';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState, type RefObject } from 'react';
import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floorPoint, sightAt, watchDrags } from '../floorPick.ts';
import type { Detail } from '../furniture/geometry.ts';
import { createFurnitureBuilder } from '../furniture/joined.ts';
import { DRAW_ORDER, FURNITURE_MATERIALS } from '../materials.ts';
import { tinted } from '../people/tinted.ts';
import { looksFrom } from '../ViewedFrom.tsx';
import { onFloor } from './buildKeys.ts';
import { buildStore, findItem, GRID, useBuild } from './buildStore.ts';
import { pickItem } from './pick.ts';

/** In directions of the screen. */
export type NudgeHandler = (right: number, forward: number) => void;

/** Above rugs, shadows and navigation guides. */
const MARK_HEIGHT = 0.056;
const MARK_ORDER = DRAW_ORDER.glass + 1;

const MARK_MATERIAL = new MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  depthTest: false,
  depthWrite: false,
});
const GHOST_MATERIALS = {
  ...FURNITURE_MATERIALS,
  body: new MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
  }),
};

type Colour = readonly [r: number, g: number, b: number];
const COLOURS = {
  selected: [0.26, 0.11, 0.92],
  fixed: [0.91, 0.34, 0.01],
  valid: [0.02, 0.55, 0.12],
  invalid: [0.86, 0.05, 0.05],
} satisfies Record<string, Colour>;
type Mark = keyof typeof COLOURS;

/** A flat strip between two points, in metres. */
function strip(from: Point, to: Point, width: number) {
  const [x, z] = [to.x - from.x, to.z - from.z];
  return new PlaneGeometry(Math.hypot(x, z) + width, width)
    .rotateX(-Math.PI / 2)
    .rotateY(Math.atan2(-z, x))
    .translate((from.x + to.x) / 2, 0, (from.z + to.z) / 2);
}
type Point = { x: number; z: number };

/**
 * A frame around an area. What can't be placed also gets a cross, because
 * colour alone is not enough.
 */
function frameAround({ width, depth }: Size, mark: Mark, pixel: number) {
  const [x, z] = [width / 2 + 0.05, depth / 2 + 0.05];
  const corners = [
    { x: -x, z: -z },
    { x, z: -z },
    { x, z },
    { x: -x, z },
  ] as const;
  const lines: (readonly [Point, Point])[] = corners.map((corner, i) => [
    corner,
    corners[(i + 1) % 4]!,
  ]);
  if (mark === 'invalid') {
    lines.push([corners[0], corners[2]], [corners[1], corners[3]]);
  }
  const colour = COLOURS[mark];
  const isHeld = mark === 'valid' || mark === 'invalid';
  // The light edge shows on dark floors, and the colour on light ones.
  return mergeGeometries([
    ...(isHeld
      ? [
          tinted(new PlaneGeometry(2 * x, 2 * z).rotateX(-Math.PI / 2), [
            ...colour,
            0.28,
          ]),
        ]
      : []),
    ...lines.map(([a, b]) => tinted(strip(a, b, 5 * pixel), [1, 1, 1, 0.9])),
    ...lines.map(([a, b]) => tinted(strip(a, b, 3 * pixel), [...colour, 1])),
  ]);
}

/** In metres, rounded so that zooming seldom needs new shapes. */
const pixelAt = (zoom: number) =>
  1.25 ** Math.round(-Math.log(zoom) / Math.log(1.25));

/** Equally wide on the screen from near and far. */
function Frame({ area, mark }: { area: Rect; mark: Mark }) {
  const { width, depth } = area;
  const camera = useThree((state) => state.camera);
  const [pixel, setPixel] = useState(() => pixelAt(camera.zoom));
  useFrame(() => {
    // Does nothing while the value is the same.
    setPixel(pixelAt(camera.zoom));
  });
  const geometry = useMemo(
    () => frameAround({ width, depth }, mark, pixel),
    [width, depth, mark, pixel],
  );
  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );
  return (
    <mesh
      geometry={geometry}
      material={MARK_MATERIAL}
      position={[area.x + width / 2, MARK_HEIGHT, area.z + depth / 2]}
      renderOrder={MARK_ORDER}
    />
  );
}

/** Half the size of the piece of grid around a held item, in metres. */
const GRID_REACH = 2.5;
const GRID_MATERIAL = new LineBasicMaterial({
  color: '#5b21b6',
  transparent: true,
  opacity: 0.45,
});
const GRID_LINES = (() => {
  const points: number[] = [];
  for (let at = -GRID_REACH; at <= GRID_REACH; at += GRID.normal) {
    points.push(at, 0, -GRID_REACH, at, 0, GRID_REACH);
    points.push(-GRID_REACH, 0, at, GRID_REACH, 0, at);
  }
  return new BufferGeometry().setAttribute(
    'position',
    new Float32BufferAttribute(points, 3),
  );
})();
const onGrid = (value: number) => Math.round(value / GRID.normal) * GRID.normal;

/** The held item. Moving it only changes its position, never its shape. */
function Ghost({ item, detail }: { item: LayoutItem; detail: Detail }) {
  const { asset, accent } = item;
  const meshes = useMemo(() => {
    const place = { id: '', roomId: '', x: 0, y: 0, z: 0, turn: 0 } as const;
    return createFurnitureBuilder(detail)([{ ...place, asset, accent }]).joined;
  }, [asset, accent, detail]);
  useEffect(
    () => () => {
      for (const { geometry } of meshes) geometry.dispose();
    },
    [meshes],
  );
  return (
    <group
      position={[item.x, 0.01, item.z]}
      rotation-y={(item.turn * Math.PI) / 2}
    >
      {meshes.map(({ finish, geometry }) => (
        <mesh
          key={finish}
          geometry={geometry}
          material={GHOST_MATERIALS[finish]}
          renderOrder={MARK_ORDER}
        />
      ))}
    </group>
  );
}

function areaOf(item: LayoutItem): Rect | undefined {
  const { footprint, rug } = factsOf(item.asset);
  const size = footprint ?? rug;
  return size && placedArea(item, size);
}

interface BuildSceneProps {
  detail: Detail;
  nudgeRef: RefObject<NudgeHandler | null>;
}

const direction = new Vector3();

/** Selection, preview and mouse control of Build Mode. */
export function BuildScene({ detail, nudgeRef }: BuildSceneProps) {
  const get = useThree((state) => state.get);
  const element = useThree((state) => state.gl.domElement);
  const state = useBuild();
  const { held } = state;

  useEffect(() => {
    const drags = watchDrags(element);
    const point = (event: MouseEvent) => {
      const at = floorPoint(sightAt(event, element, get().camera));
      if (at) buildStore.point(at.x, at.z);
    };
    const onMove = (event: PointerEvent) => {
      // With a button down, the camera moves instead.
      if (event.buttons === 0 && buildStore.get().held) point(event);
    };
    const onClick = (event: MouseEvent) => {
      if (!drags.isClick(event)) return;
      if (buildStore.get().held) {
        point(event);
        buildStore.place();
        return;
      }
      const { camera } = get();
      const sight = sightAt(event, element, camera);
      camera.getWorldDirection(direction);
      const standing = buildStore
        .get()
        .items.map((item) => ({ ...item, y: 0 }));
      const found = pickItem(sight, [...standing, ...FIXED_ITEMS], (wall) =>
        looksFrom(OPPOSITE[wall], direction),
      );
      buildStore.select(found?.id ?? null);
    };
    element.addEventListener('pointermove', onMove);
    element.addEventListener('click', onClick);
    nudgeRef.current = (right, forward) => {
      const step = onFloor(
        right,
        forward,
        get().camera.getWorldDirection(direction),
      );
      buildStore.nudge(step.x, step.z);
    };
    return () => {
      drags.stop();
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('click', onClick);
      nudgeRef.current = null;
    };
  }, [element, get, nudgeRef]);

  if (held) {
    const area = areaOf(held.item);
    const valid = held.check.problems.length === 0;
    return (
      <>
        <lineSegments
          geometry={GRID_LINES}
          material={GRID_MATERIAL}
          position={[onGrid(held.item.x), MARK_HEIGHT, onGrid(held.item.z)]}
          renderOrder={DRAW_ORDER.halo}
        />
        {area && <Frame area={area} mark={valid ? 'valid' : 'invalid'} />}
        <Ghost item={held.item} detail={detail} />
      </>
    );
  }
  const selected = findItem(state, state.selectedId);
  const area = selected && areaOf(selected);
  if (!selected || !area) return null;
  const fixed = 'y' in selected && fixedReason(selected) !== undefined;
  return <Frame area={area} mark={fixed ? 'fixed' : 'selected'} />;
}
