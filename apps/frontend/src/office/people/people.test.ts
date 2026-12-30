import { INITIAL_TEAM } from '@office/shared';
import {
  Box3,
  type BufferAttribute,
  ImageBitmapLoader,
  type MeshStandardMaterial,
  type SkinnedMesh,
} from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AVATARS, officeAvatars } from './avatars.ts';
import file from './characters.glb?inline';
import {
  disposeCharacters,
  loadCharacters,
  readCharacters,
  type CharacterModel,
} from './models.ts';

/** Everyone's own model, by name. */
const OWN_FILES = new Map(
  Object.entries(
    import.meta.glob<string>('./characters/*.glb', {
      eager: true,
      query: '?inline',
      import: 'default',
    }),
  ).map(([path, data]) => [/([a-z]+)\.glb$/.exec(path)![1]!, data]),
);
const NAMES = AVATARS.map(({ model }) => model);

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

/** What the people can move in their own models, beyond the shared joints. */
const EXTRA_JOINTS = [
  'jaw',
  ...['L', 'R'].flatMap((side) =>
    ['fingers', 'thumb', 'toes'].map((joint) => joint + side),
  ),
];

async function read(url: string): Promise<Map<string, CharacterModel>> {
  const data = await (await fetch(url)).arrayBuffer();
  return readCharacters((await new GLTFLoader().parseAsync(data, '')).scene);
}

function countTriangles({ geometry }: SkinnedMesh): number {
  return geometry.index!.count / 3;
}

function expectSoundBody(mesh: SkinnedMesh, joints: string[]): void {
  const { geometry, skeleton } = mesh;
  expect(skeleton.bones.map(({ name }) => name).toSorted()).toEqual(
    joints.toSorted(),
  );
  // Standing on the floor, with an adult's height.
  const { min, max } = new Box3().setFromBufferAttribute(
    geometry.attributes.position as BufferAttribute,
  );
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

describe('earlier shared file', () => {
  let models: Map<string, CharacterModel>;
  beforeAll(async () => {
    models = await read(file);
  });

  it('has exactly the characters in use', () => {
    expect([...models.keys()].toSorted()).toEqual(
      AVATARS.map(({ model }) => model).toSorted(),
    );
  });

  it.each(AVATARS)('has a light, jointed body for $displayName', (avatar) => {
    const { full, simple } = models.get(avatar.model)!;
    expect(countTriangles(full)).toBeLessThan(15_000);
    expect(countTriangles(simple)).toBeLessThan(6_000);
    expect(countTriangles(simple)).toBeGreaterThan(2_000);
    for (const mesh of [full, simple]) {
      expectSoundBody(
        mesh,
        JOINTS.map((joint) => `${avatar.model}-${joint}`),
      );
    }
  });
});

describe('own models', () => {
  const own = new Map<string, CharacterModel>();
  beforeAll(async () => {
    for (const [name, data] of OWN_FILES) {
      const models = await read(data);
      expect([...models.keys()]).toEqual([name]);
      own.set(name, models.get(name)!);
    }
  });

  it('exist for everyone, and for nobody else', () => {
    expect([...own.keys()].toSorted()).toEqual(NAMES.toSorted());
  });

  describe.each(NAMES)('%s', (name) => {
    it('stays within the triangle budget', () => {
      const { full, simple } = own.get(name)!;
      expect(countTriangles(full)).toBeLessThan(24_000);
      expect(countTriangles(simple)).toBeLessThan(6_000);
    });

    it('has the same joints as the others, also for hands, feet and jaw', () => {
      const { full, simple } = own.get(name)!;
      for (const mesh of [full, simple]) {
        expectSoundBody(
          mesh,
          [...JOINTS, ...EXTRA_JOINTS].map((joint) => `${name}-${joint}`),
        );
        expect(mesh.geometry.attributes.uv).toBeDefined();
      }
    });

    it('can blink, smile and raise the eyebrows in detail', () => {
      const { full, simple } = own.get(name)!;
      expect(Object.keys(full.morphTargetDictionary!)).toEqual([
        'blink',
        'smile',
        'browsUp',
      ]);
      expect(full.morphTargetInfluences).toEqual([0, 0, 0]);
      expect(simple.morphTargetDictionary).toBeUndefined();
    });
  });
});

describe('loading the characters', () => {
  const load = (...blocked: string[]) => {
    const requests = vi
      .spyOn(GLTFLoader.prototype, 'loadAsync')
      .mockImplementation(async (url) => {
        if (blocked.some((part) => url.includes(part))) {
          throw new Error('blocked');
        }
        const name = NAMES.find((person) => url.includes(`/${person}.glb`));
        const data = name ? OWN_FILES.get(name)! : file;
        return new GLTFLoader().parseAsync(
          await (await fetch(data)).arrayBuffer(),
          '',
        );
      });
    const pictures = vi
      .spyOn(ImageBitmapLoader.prototype, 'loadAsync')
      .mockResolvedValue({} as ImageBitmap);
    return { pictures, requests, loading: loadCharacters(NAMES) };
  };
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses the own models and loads their relief only when asked', async () => {
    const { pictures, requests, loading } = load();
    const models = await loading;
    expect([...models.keys()]).toEqual(NAMES);
    expect(requests).toHaveBeenCalledTimes(8);
    expect(pictures).toHaveBeenCalledTimes(8);
    const sophie = models.get('sophie')!;
    expect(sophie.full.skeleton.bones).toHaveLength(24);
    expect(sophie.detailReady).toBe(false);
    const relief = () =>
      (sophie.full.material as MeshStandardMaterial).normalMap;
    expect(relief()).toBeNull();
    await Promise.all([sophie.prepareDetail!(), sophie.prepareDetail!()]);
    expect(sophie.detailReady).toBe(true);
    expect(relief()).not.toBeNull();
    expect(pictures).toHaveBeenCalledTimes(9);
    expect(models.get('paul')!.detailReady).toBe(false);
    disposeCharacters(models);
  });

  it('shows the earlier model of anyone whose own one fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const models = await load('/joao.glb', '/paul.glb').loading;
    expect([...models.keys()].toSorted()).toEqual(NAMES.toSorted());
    for (const name of NAMES) {
      const earlier = ['joao', 'paul'].includes(name);
      const { full, detailReady } = models.get(name)!;
      expect(full.skeleton.bones).toHaveLength(earlier ? 17 : 24);
      expect(detailReady).toBe(earlier);
    }
    expect(warn).toHaveBeenCalledWith(
      'Using the earlier models of: joao, paul',
    );
  });

  it('shows the others if the earlier model fails too', async () => {
    vi.spyOn(console, 'warn').mockReturnValue();
    const models = await load('/joao.glb', 'characters.glb').loading;
    expect(models.size).toBe(7);
    expect(models.has('joao')).toBe(false);
  });

  it('fails if nobody can be loaded', async () => {
    await expect(load('.glb').loading).rejects.toThrow('blocked');
  });
});
