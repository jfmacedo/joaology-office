import type { Side } from '@office/shared/office/layout.ts';
import { OFFICE_DEPTH, OFFICE_WIDTH } from '@office/shared/office/layout.ts';
import { factsOf } from '@office/shared/office/furniture.ts';
import {
  placedArea,
  type Placement,
} from '@office/shared/office/placements.ts';
import { Box3, Mesh, MeshBasicMaterial, Vector3, type Raycaster } from 'three';
import { assetFor } from '../furniture/catalogue.ts';
import { createAssetBuilder, toGeometry } from '../furniture/geometry.ts';

/** Nothing in the office is higher, in metres. */
const HIGHEST = 3;
const build = createAssetBuilder('simple');
const material = new MeshBasicMaterial();
/** What can be seen of an asset, prepared when it is first needed. */
const shapes = new Map<string, readonly Mesh[]>();

function shapeOf(asset: string): readonly Mesh[] {
  let shape = shapes.get(asset);
  if (!shape) {
    // Light on the floor is no part of a lamp.
    const { body, accent, glow, glass } = build(assetFor(asset));
    shape = [body, accent, glow, glass].flatMap((data) =>
      data ? [new Mesh(toGeometry(data), material)] : [],
    );
    shapes.set(asset, shape);
  }
  return shape;
}

const box = new Box3();
const point = new Vector3();

/** Quickly rules out most furniture that a line of sight passes. */
function mayMeet(raycaster: Raycaster, item: Placement): boolean {
  const { footprint, rug } = factsOf(item.asset);
  const size = footprint ?? rug;
  if (!size) return true;
  const { x, z, width, depth } = placedArea(item, size);
  const reach = (assetFor(item.asset).overhang ?? 0) + 0.06;
  box.min.set(x - reach, item.y - 0.1, z - reach);
  box.max.set(x + width + reach, item.y + HIGHEST, z + depth + reach);
  box.translate(point.set(-OFFICE_WIDTH / 2, 0, -OFFICE_DEPTH / 2));
  return raycaster.ray.intersectsBox(box);
}

/**
 * The furniture that is seen at a point, or undefined. Furniture is drawn as a
 * few joined pieces, so the drawing itself can't tell. One can click through
 * walls and people.
 */
export function pickItem<Item extends Placement>(
  raycaster: Raycaster,
  items: readonly Item[],
  /** Whether what belongs to a wall is drawn from here. */
  isWallShown: (wall: Side) => boolean,
): Item | undefined {
  let nearest = Infinity;
  let found: Item | undefined;
  for (const item of items) {
    if (item.wall && !isWallShown(item.wall)) continue;
    if (!mayMeet(raycaster, item)) continue;
    for (const mesh of shapeOf(item.asset)) {
      mesh.position.set(
        item.x - OFFICE_WIDTH / 2,
        item.y,
        item.z - OFFICE_DEPTH / 2,
      );
      mesh.rotation.y = (item.turn * Math.PI) / 2;
      mesh.updateMatrixWorld();
      const [hit] = raycaster.intersectObject(mesh, false);
      if (!hit || hit.distance >= nearest) continue;
      nearest = hit.distance;
      found = item;
    }
  }
  return found;
}
