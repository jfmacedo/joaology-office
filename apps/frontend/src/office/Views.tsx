import { useEffect, useMemo } from 'react';
import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import type { Side } from '@office/shared/office/layout.ts';
import { DRAW_ORDER } from './materials.ts';
import { WALL_HEIGHT } from './officeBoxes.ts';
import { drawStreet, STREET } from './street.ts';
import { ViewedFrom } from './ViewedFrom.tsx';
import { OPPOSITE, WALLS } from '@office/shared/office/walls.ts';

const SIDES: readonly Side[] = ['north', 'south', 'east', 'west'];

/**
 * Upright panes behind the windows on one side, facing into the office. They
 * are opaque, so no transparent layers have to be sorted.
 */
function panes(side: Side): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const top = WALL_HEIGHT - 0.05;
  for (const run of WALLS) {
    if (run.kind !== 'window' || run.exterior !== side) continue;
    // Seen from inside, the start of the view is always on the left.
    const forwards = side === 'north' || side === 'east';
    const [left, right] = forwards ? [run.from, run.to] : [run.to, run.from];
    const at = run.at + (side === 'north' || side === 'west' ? -0.03 : 0.03);
    const corner = (along: number, y: number) => {
      positions.push(...(run.axis === 'x' ? [along, y, at] : [at, y, along]));
      uvs.push((forwards ? along : -along) / STREET.width, y / STREET.height);
    };
    corner(left, 0.05);
    corner(right, 0.05);
    corner(right, top);
    corner(left, 0.05);
    corner(right, top);
    corner(left, top);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  return geometry;
}

/** The view through the panoramic windows, seen from inside the office. */
export function Views() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = STREET.width * STREET.pixels;
    canvas.height = STREET.height * STREET.pixels;
    const context = canvas.getContext('2d');
    if (context) {
      context.scale(STREET.pixels, STREET.pixels);
      drawStreet(context);
    }
    const created = new CanvasTexture(canvas);
    created.colorSpace = SRGBColorSpace;
    created.wrapS = RepeatWrapping;
    created.anisotropy = 4;
    return created;
  }, []);
  const sides = useMemo(
    () => SIDES.map((side) => ({ side, geometry: panes(side) })),
    [],
  );
  useEffect(
    () => () => {
      texture.dispose();
      for (const { geometry } of sides) geometry.dispose();
    },
    [texture, sides],
  );
  return sides.map(({ side, geometry }) => (
    <ViewedFrom key={side} side={OPPOSITE[side]}>
      <mesh geometry={geometry} renderOrder={DRAW_ORDER.floor}>
        <meshBasicMaterial map={texture} />
      </mesh>
    </ViewedFrom>
  ));
}
