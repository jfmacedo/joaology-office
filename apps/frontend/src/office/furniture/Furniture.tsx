import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Color, Object3D, type InstancedMesh } from 'three';
import { DRAW_ORDER, FURNITURE_MATERIALS } from '../materials.ts';
import type { Finish } from './geometry.ts';
import type { FurnitureMeshes, RepeatedMesh } from './joined.ts';

const ORDER: Record<Finish, number> = {
  body: DRAW_ORDER.objects,
  accent: DRAW_ORDER.objects,
  glow: DRAW_ORDER.objects,
  halo: DRAW_ORDER.halo,
  glass: DRAW_ORDER.glass,
};
const isSolid = (finish: Finish) => finish === 'body' || finish === 'accent';

function Copies({ geometry, placements, finish }: RepeatedMesh) {
  const tinted = finish === 'accent';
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
      args={[geometry, FURNITURE_MATERIALS[finish], placements.length]}
      castShadow={isSolid(finish)}
      receiveShadow={isSolid(finish)}
      renderOrder={ORDER[finish]}
    />
  );
}

/** Draws prepared furniture with as few draw calls as is sensible. */
export function Furniture({ meshes }: { meshes: FurnitureMeshes }) {
  useEffect(
    () => () => {
      for (const { geometry } of [...meshes.joined, ...meshes.repeated]) {
        geometry.dispose();
      }
    },
    [meshes],
  );
  return (
    <>
      {meshes.joined.map(({ finish, geometry }) => (
        <mesh
          key={finish}
          geometry={geometry}
          material={FURNITURE_MATERIALS[finish]}
          castShadow={isSolid(finish)}
          receiveShadow={isSolid(finish)}
          renderOrder={ORDER[finish]}
        />
      ))}
      {meshes.repeated.map((mesh) => (
        <Copies key={mesh.geometry.uuid} {...mesh} />
      ))}
    </>
  );
}
