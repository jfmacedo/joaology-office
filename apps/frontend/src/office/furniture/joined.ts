import { Color, Matrix4, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { assetFor } from './catalogue.ts';
import { buildAsset, type AssetGeometry } from './geometry.ts';
import type { Placement } from './placements.ts';

type JoinedFinish = Exclude<keyof AssetGeometry, 'accent'>;

/** Paints the parts that take the colour of their placement. */
function tint(geometry: BufferGeometry, accent: string): BufferGeometry {
  const color = new Color(accent);
  const colors = geometry.getAttribute('color');
  for (let i = 0; i < colors.count; i++) {
    colors.setXYZ(
      i,
      colors.getX(i) * color.r,
      colors.getY(i) * color.g,
      colors.getZ(i) * color.b,
    );
  }
  return geometry;
}

/** Joins placed items into one geometry per finish, in office coordinates. */
export function joinPlacements(
  placements: readonly Placement[],
): { finish: JoinedFinish; geometry: BufferGeometry }[] {
  const groups: Record<JoinedFinish, BufferGeometry[]> = {
    body: [],
    glow: [],
    halo: [],
    glass: [],
  };
  for (const { asset, x, y, z, turn, accent } of placements) {
    const place = new Matrix4()
      .makeRotationY((turn * Math.PI) / 2)
      .setPosition(x, y, z);
    const { accent: tinted, ...parts } = buildAsset(assetFor(asset));
    if (tinted) groups.body.push(tint(tinted, accent).applyMatrix4(place));
    for (const finish of Object.keys(groups) as JoinedFinish[]) {
      const part = parts[finish];
      if (part) groups[finish].push(part.applyMatrix4(place));
    }
  }
  return (Object.keys(groups) as JoinedFinish[])
    .filter((finish) => groups[finish].length > 0)
    .map((finish) => ({ finish, geometry: mergeGeometries(groups[finish]) }));
}
