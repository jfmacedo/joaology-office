import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import {
  Color,
  Matrix4,
  Quaternion,
  Vector3,
  type InstancedMesh,
  type Material,
} from 'three';
import { BOX_GEOMETRY, BOX_MATERIAL } from './materials.ts';
import type { Box } from './officeBoxes.ts';

interface BoxesProps {
  boxes: readonly Box[];
  castShadow?: boolean;
  receiveShadow?: boolean;
  renderOrder?: number;
  material?: Material;
}

/** Draws any number of coloured boxes in a single draw call. */
export function Boxes({
  boxes,
  material = BOX_MATERIAL,
  ...options
}: BoxesProps) {
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new Matrix4();
    const color = new Color();
    const upright = new Quaternion();
    boxes.forEach((box, index) => {
      matrix.compose(
        new Vector3(...box.position),
        upright,
        new Vector3(...box.size),
      );
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color.set(box.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [boxes, invalidate]);

  return (
    <instancedMesh
      key={boxes.length}
      ref={ref}
      args={[BOX_GEOMETRY, material, boxes.length]}
      {...options}
    />
  );
}
