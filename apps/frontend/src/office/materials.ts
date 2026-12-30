import {
  BoxGeometry,
  FrontSide,
  MeshBasicMaterial,
  MeshLambertMaterial,
} from 'three';
import type { Finish } from './furniture/geometry.ts';

/**
 * Materials shared by the whole office. Undersides are left out of the
 * furniture, so shadows are cast by the faces towards the sun.
 */
const solid = new MeshLambertMaterial({
  vertexColors: true,
  shadowSide: FrontSide,
});

export const FURNITURE_MATERIALS = {
  body: solid,
  accent: solid,
  glow: new MeshBasicMaterial({ vertexColors: true }),
  halo: new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  }),
  glass: new MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  }),
} satisfies Record<Finish, unknown>;

/** Matte skin, hair and cloth. The colours are part of the characters. */
export const CHARACTER_MATERIAL = new MeshLambertMaterial({
  vertexColors: true,
});

export const BOX_MATERIAL = new MeshLambertMaterial({ shadowSide: FrontSide });
export const PANE_MATERIAL = new MeshLambertMaterial({
  transparent: true,
  opacity: 0.16,
  depthWrite: false,
});

/** A box without its underside, which the camera never sees. */
export const BOX_GEOMETRY = createOpenBox();

function createOpenBox(): BoxGeometry {
  const box = new BoxGeometry();
  // Six corners per side, in the order east, west, top, bottom, south, north.
  const corners = [...box.index!.array];
  corners.splice(3 * 6, 6);
  box.setIndex(corners);
  box.clearGroups();
  return box;
}

/**
 * What is drawn first hides what comes later, which saves work. The floor is
 * behind almost everything. Halos must come before glass.
 */
export const DRAW_ORDER = { objects: 0, floor: 1, halo: 2, glass: 3 };
