import { INITIAL_TEAM } from '@office/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AVATARS, officeAvatars } from './avatars.ts';
import file from './characters.glb?inline';
import { readCharacters, type CharacterModel } from './models.ts';

const JOINTS = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  ...['L', 'R'].flatMap((side) =>
    ['upperArm', 'lowerArm', 'hand', 'upperLeg', 'lowerLeg', 'foot'].map(
      (joint) => joint + side,
    ),
  ),
];

describe('avatars', () => {
  it('shows the CEO and the seven employees, each with an own character', () => {
    expect(AVATARS).toHaveLength(8);
    expect(new Set(AVATARS.map(({ model }) => model)).size).toBe(8);
    expect(
      AVATARS.map(({ displayName, model }) => [displayName, model]),
    ).toEqual([
      ['João Macedo', 'joao'],
      ['Sophie', 'sophie'],
      ['Will', 'will'],
      ['Julia', 'julia'],
      ['Alex', 'alex'],
      ['Paul', 'paul'],
      ['Daniel', 'daniel'],
      ['Charlotte', 'charlotte'],
    ]);
  });

  it('lets the owner control only the CEO, who is not an AI employee', () => {
    const controlled = AVATARS.filter((avatar) => avatar.controlledByOwner);
    expect(controlled.map(({ personId }) => personId)).toEqual([
      INITIAL_TEAM.ceo.id,
    ]);
    expect(INITIAL_TEAM.employees.map(({ id }) => id)).not.toContain(
      controlled[0]!.personId,
    );
  });

  it('leaves out employees who are not active', () => {
    const [first, ...rest] = INITIAL_TEAM.employees;
    const team = {
      ...INITIAL_TEAM,
      employees: [{ ...first!, active: false }, ...rest],
    };
    expect(officeAvatars(team).map(({ personId }) => personId)).not.toContain(
      first!.id,
    );
  });
});

describe('character file', () => {
  let models: Map<string, CharacterModel>;
  beforeAll(async () => {
    const data = await (await fetch(file)).arrayBuffer();
    models = readCharacters(
      (await new GLTFLoader().parseAsync(data, '')).scene,
    );
  });

  it('has exactly the characters in use', () => {
    expect([...models.keys()].toSorted()).toEqual(
      AVATARS.map(({ model }) => model).toSorted(),
    );
  });

  it.each(AVATARS)('has a light, jointed body for $displayName', (avatar) => {
    const { full, simple } = models.get(avatar.model)!;
    const triangles = [full, simple].map(
      ({ geometry }) => geometry.index!.count / 3,
    ) as [number, number];
    expect(triangles[0]).toBeLessThan(15_000);
    expect(triangles[1]).toBeLessThan(6_000);
    expect(triangles[1]).toBeGreaterThan(2_000);
    for (const { geometry, skeleton } of [full, simple]) {
      expect(skeleton.bones.map(({ name }) => name).toSorted()).toEqual(
        JOINTS.map((joint) => `${avatar.model}-${joint}`).toSorted(),
      );
      // Standing on the floor, with an adult's height.
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      expect(Math.abs(min.y)).toBeLessThan(0.02);
      expect(max.y).toBeGreaterThan(1.6);
      expect(max.y).toBeLessThan(1.95);
      const weights = geometry.getAttribute('skinWeight');
      for (let i = 0; i < weights.count; i += 97) {
        const total =
          weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i);
        expect(total).toBeCloseTo(1, 2);
      }
    }
  });
});
