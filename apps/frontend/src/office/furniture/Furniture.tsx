import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  Object3D,
  type BufferGeometry,
  type InstancedMesh,
} from 'three';
import { assetFor } from './catalogue.ts';
import { buildAsset, type AssetGeometry } from './geometry.ts';
import { joinPlacements } from './joined.ts';
import type { Placement } from './placements.ts';

/** Halos come first so that glass is drawn over them. */
const FINISHES = ['body', 'accent', 'glow', 'halo', 'glass'] as const;

function FinishMaterial({ finish }: { finish: keyof AssetGeometry }) {
  switch (finish) {
    case 'body':
    case 'accent':
      return <meshLambertMaterial vertexColors />;
    case 'glow':
      return <meshBasicMaterial vertexColors />;
    case 'halo':
      return (
        <meshBasicMaterial
          vertexColors
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      );
    case 'glass':
      return (
        <meshLambertMaterial
          vertexColors
          transparent
          opacity={0.2}
          depthWrite={false}
        />
      );
  }
}

const RENDER_ORDER = { body: 0, accent: 0, glow: 0, halo: 1, glass: 2 };

interface CopiesProps {
  geometry: BufferGeometry;
  placements: readonly Placement[];
  finish: keyof AssetGeometry;
}

function Copies({ geometry, placements, finish }: CopiesProps) {
  const tinted = finish === 'accent';
  const opaque = tinted || finish === 'body';
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const helper = new Object3D();
    const color = new Color();
    placements.forEach(({ x, y, z, turn, accent }, index) => {
      helper.position.set(x, y, z);
      helper.rotation.y = (turn * Math.PI) / 2;
      helper.updateMatrix();
      mesh.setMatrixAt(index, helper.matrix);
      if (tinted) mesh.setColorAt(index, color.set(accent));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [geometry, placements, tinted, invalidate]);

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, undefined, placements.length]}
      castShadow={opaque}
      receiveShadow={opaque}
      renderOrder={RENDER_ORDER[finish]}
    >
      <FinishMaterial finish={finish} />
    </instancedMesh>
  );
}

function AssetCopies({
  id,
  placements,
}: {
  id: string;
  placements: readonly Placement[];
}) {
  const geometry = useMemo(() => buildAsset(assetFor(id)), [id]);
  return FINISHES.map((finish) => {
    const part = geometry[finish];
    return (
      part && (
        <Copies
          key={finish}
          geometry={part}
          placements={placements}
          finish={finish}
        />
      )
    );
  });
}

/** Items that appear only once or twice, joined into one mesh per finish. */
function SingleItems({ placements }: { placements: readonly Placement[] }) {
  const meshes = useMemo(() => joinPlacements(placements), [placements]);
  return meshes.map(({ finish, geometry }) => (
    <mesh
      key={finish}
      geometry={geometry}
      castShadow={finish === 'body'}
      receiveShadow={finish === 'body'}
      renderOrder={RENDER_ORDER[finish]}
    >
      <FinishMaterial finish={finish} />
    </mesh>
  ));
}

/** From this many copies on, sharing one geometry saves more than joining. */
const MIN_COPIES = 3;

/** Draws furniture with as few draw calls as is sensible. */
export function Furniture({
  placements,
}: {
  placements: readonly Placement[];
}) {
  const { repeated, single } = useMemo(() => {
    const byAsset = new Map<string, Placement[]>();
    for (const placement of placements) {
      const copies = byAsset.get(placement.asset) ?? [];
      byAsset.set(placement.asset, [...copies, placement]);
    }
    const groups = [...byAsset];
    return {
      repeated: groups.filter(([, copies]) => copies.length >= MIN_COPIES),
      single: groups
        .filter(([, copies]) => copies.length < MIN_COPIES)
        .flatMap(([, copies]) => copies),
    };
  }, [placements]);
  return (
    <>
      <SingleItems placements={single} />
      {repeated.map(([id, copies]) => (
        <AssetCopies
          key={`${id}-${copies.length}`}
          id={id}
          placements={copies}
        />
      ))}
    </>
  );
}
