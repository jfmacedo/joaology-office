import { OFFICE_DEPTH, OFFICE_WIDTH } from '@office/shared/office/layout.ts';
import { PLACEMENTS } from '@office/shared/office/placements.ts';
import { OPPOSITE } from '@office/shared/office/walls.ts';
import { OrthographicCamera, Raycaster, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { applyCameraAction, resetCamera } from '../camera.ts';
import { looksFrom } from '../ViewedFrom.tsx';
import { pickItem } from './pick.ts';

/** Clicks what is seen at a place in the office, after turning the camera. */
function pickAt(x: number, y: number, z: number, turns = 0) {
  const camera = new OrthographicCamera(-700, 700, 400, -400, 0.1, 200);
  const target = new Vector3();
  resetCamera(camera, target, 20);
  for (let i = 0; i < turns; i++) {
    applyCameraAction('rotate-right', camera, target, 20);
  }
  camera.updateMatrixWorld();
  const seen = new Vector3(x - OFFICE_WIDTH / 2, y, z - OFFICE_DEPTH / 2);
  seen.project(camera);
  const raycaster = new Raycaster();
  raycaster.setFromCamera(new Vector2(seen.x, seen.y), camera);
  const direction = camera.getWorldDirection(new Vector3());
  return pickItem(raycaster, PLACEMENTS, (wall) =>
    looksFrom(OPPOSITE[wall], direction),
  )?.id;
}
const find = (id: string) => PLACEMENTS.find((item) => item.id === id)!;

describe('clicking furniture', () => {
  it('finds the item that is seen, from every side', () => {
    for (const turns of [0, 3, 6, 9]) {
      for (const [id, height] of [
        ['lounge-games-table-tennis-1', 0.76],
        ['lounge-games-foosball-1', 0.9],
        ['research-research-table-1', 0.95],
        ['collaboration-high-table-1', 1],
      ] as const) {
        const { x, z } = find(id);
        expect(pickAt(x, height, z, turns), `${id} ${turns}`).toBe(id);
      }
    }
  });

  it('finds a rug only where nothing stands on it', () => {
    const { x, z } = find('ceo-office-rug-large-1');
    expect(pickAt(x, 0.03, z + 1.6)).toMatch(/rug-large|visitor-chair/);
    expect(pickAt(x, 0.7, z)).toBe('ceo-office-executive-desk-1');
  });

  it('finds nothing in a corridor or outside', () => {
    expect(pickAt(10, 0, 8)).toBeUndefined();
    expect(pickAt(-5, 0, -5)).toBeUndefined();
  });

  it('leaves out what hangs on a wall that is hidden from here', () => {
    const { x, y, z } = find('development-development-dashboard-1');
    const seen = [0, 3, 6, 9].map((turns) =>
      pickAt(x + 0.1, y + 0.5, z, turns),
    );
    expect(seen).toContain('development-development-dashboard-1');
    expect(
      seen.filter((id) => id === 'development-development-dashboard-1').length,
    ).toBeLessThan(4);
  });
});
