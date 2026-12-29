import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import { Vector3, type Group } from 'three';
import type { Side } from './layout.ts';

/** Whether the camera looks at the office from a side. */
export function looksFrom(side: Side, direction: Vector3): boolean {
  // Opposite sides are never both true, even when looking straight along a wall.
  switch (side) {
    case 'south':
      return direction.z < 1e-6;
    case 'north':
      return direction.z >= 1e-6;
    case 'east':
      return direction.x < 1e-6;
    case 'west':
      return direction.x >= 1e-6;
  }
}

/** Shows its content only while the camera looks from the given side. */
export function ViewedFrom({
  side,
  children,
}: {
  side: Side;
  children: ReactNode;
}) {
  const ref = useRef<Group>(null);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    ref.current.visible = looksFrom(
      side,
      camera.getWorldDirection(new Vector3()),
    );
  });
  return <group ref={ref}>{children}</group>;
}
