import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Raycaster,
  Vector2,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { applyCameraAction, limitPan, resetCamera } from './camera.ts';
import { floorPoint, coveringPoint } from './floorPick.ts';
import { OFFICE_DEPTH, OFFICE_WIDTH } from '@office/shared/office/layout.ts';

/** Looks at an office position after some camera actions, as a click would. */
function aimAt(x: number, z: number, steps = 0): Raycaster {
  const camera = new OrthographicCamera(-700, 700, 400, -400, 0.1, 200);
  const target = new Vector3();
  resetCamera(camera, target, 20);
  for (let i = 0; i < steps; i++) {
    applyCameraAction('rotate-right', camera, target, 20);
    applyCameraAction('zoom-in', camera, target, 20);
    applyCameraAction('pan-left', camera, target, 20);
  }
  limitPan(camera, target);
  camera.updateMatrixWorld();
  const seen = new Vector3(x - OFFICE_WIDTH / 2, 0, z - OFFICE_DEPTH / 2);
  seen.project(camera);
  const raycaster = new Raycaster();
  raycaster.setFromCamera(new Vector2(seen.x, seen.y), camera);
  return raycaster;
}

function block(height: number, { transparent = false, visible = true } = {}) {
  const mesh = new Mesh(
    new BoxGeometry(1, height, 1).translate(0, height / 2, 0),
    new MeshBasicMaterial({ transparent }),
  );
  const scene = new Group().add(mesh);
  scene.visible = visible;
  scene.updateMatrixWorld();
  return scene;
}

describe('clicking the floor', () => {
  it.each([0, 1, 5, 12])(
    'finds the office position after %i camera steps',
    (steps) => {
      for (const [x, z] of [
        [16, 8],
        [2.5, 29],
        [38, 1],
      ] as const) {
        const point = floorPoint(aimAt(x, z, steps));
        expect(point?.x).toBeCloseTo(x);
        expect(point?.z).toBeCloseTo(z);
      }
    },
  );

  it('is stopped by furniture and walls in front of the floor', () => {
    const middle = aimAt(OFFICE_WIDTH / 2, OFFICE_DEPTH / 2);
    expect(coveringPoint(block(1), middle)).not.toBeNull();
    // The floor behind the block is hidden by it as well.
    const behind = aimAt(OFFICE_WIDTH / 2 - 0.8, OFFICE_DEPTH / 2 - 0.8);
    expect(coveringPoint(block(1), behind)).not.toBeNull();
    const beside = aimAt(OFFICE_WIDTH / 2 + 2, OFFICE_DEPTH / 2);
    expect(coveringPoint(block(1), beside)).toBeNull();
  });

  it('goes through rugs, glass and hidden walls', () => {
    const middle = aimAt(OFFICE_WIDTH / 2, OFFICE_DEPTH / 2);
    expect(coveringPoint(block(0.042), middle)).toBeNull();
    expect(coveringPoint(block(1, { transparent: true }), middle)).toBeNull();
    expect(coveringPoint(block(1, { visible: false }), middle)).toBeNull();
  });
});
