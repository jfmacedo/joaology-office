import {
  Mesh,
  type SkinnedMesh,
  Sphere,
  Vector3,
  type Group,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CHARACTER_MATERIAL } from '../materials.ts';
import charactersUrl from './characters.glb?url';
import { readRig, type Rig } from './animation/rig.ts';
import { loadTexturedMaterials } from './textured.ts';

/** Everyone's own files: a body, and pictures for its colours and relief. */
const FILES = import.meta.glob<string>('./characters/*', {
  eager: true,
  query: '?url',
  import: 'default',
});

export interface CharacterModel {
  /** The joints and both versions of the body. */
  root: Object3D;
  /** Joint positions and the approved stance, read before any movement. */
  rig: Rig;
  full: SkinnedMesh;
  simple: SkinnedMesh;
  /** Whether everything the detailed body needs has been loaded. */
  detailReady: boolean;
  /** Loads what is missing. Does nothing if that is done or under way. */
  prepareDetail?: () => Promise<void>;
  dispose: () => void;
}

/** Encloses a character in any pose, so it need not be measured. */
const REACH = new Sphere(new Vector3(0, 0.95, 0), 1.25);

/** Reads the characters by name. */
export function readCharacters(scene: Group): Map<string, CharacterModel> {
  const models = new Map<string, CharacterModel>();
  for (const root of scene.children) {
    const meshes: SkinnedMesh[] = [];
    root.traverse((child) => {
      if ((child as SkinnedMesh).isSkinnedMesh) {
        meshes.push(child as SkinnedMesh);
      }
    });
    const [full, simple] = [
      `${root.name}-mesh`,
      `${root.name}-mesh-simple`,
    ].map((name) => meshes.find((mesh) => mesh.name === name));
    if (!full || !simple) throw new Error(`Incomplete character: ${root.name}`);
    for (const mesh of [full, simple]) {
      mesh.material = CHARACTER_MATERIAL;
      mesh.boundingSphere = REACH.clone();
      mesh.receiveShadow = true;
    }
    models.set(root.name, {
      root,
      rig: readRig(root),
      full,
      simple,
      detailReady: true,
      dispose: () => {
        for (const mesh of [full, simple]) {
          mesh.geometry.dispose();
          mesh.skeleton.dispose();
        }
      },
    });
  }
  return models;
}

async function loadFile(url: string): Promise<Map<string, CharacterModel>> {
  const { scene } = await new GLTFLoader().loadAsync(url);
  scene.traverse((child) => {
    if (child instanceof Mesh && !Array.isArray(child.material)) {
      (child.material as { dispose: () => void }).dispose();
    }
  });
  return readCharacters(scene);
}

/** Someone's own model, made in Blender, with pictures of its surface. */
async function loadPerson(name: string): Promise<CharacterModel> {
  const [body, colour, relief] = ['.glb', '-colour.jpg', '-normal.jpg'].map(
    (ending) => FILES[`./characters/${name}${ending}`],
  );
  if (!body || !colour || !relief) throw new Error(`No files for ${name}`);
  const [bodies, pictures] = await Promise.allSettled([
    loadFile(body),
    loadTexturedMaterials(colour, relief),
  ]);
  const found =
    bodies.status === 'fulfilled' ? bodies.value.get(name) : undefined;
  if (!found || pictures.status === 'rejected') {
    found?.dispose();
    if (pictures.status === 'fulfilled') pictures.value.dispose();
    throw new Error(`Could not load the model of ${name}`);
  }
  const materials = pictures.value;
  found.full.material = materials.full;
  found.simple.material = materials.simple;
  let pending: Promise<void> | undefined;
  const model: CharacterModel = {
    ...found,
    detailReady: false,
    prepareDetail: () =>
      (pending ??= materials.loadRelief().then(() => {
        model.detailReady = true;
      })),
    dispose: () => {
      found.dispose();
      materials.dispose();
    },
  };
  return model;
}

/**
 * Loads the people by name. Whoever's own model can't be loaded appears as in
 * the earlier shared file, which is only fetched in that case.
 */
export async function loadCharacters(
  names: readonly string[],
): Promise<Map<string, CharacterModel>> {
  const results = await Promise.allSettled(names.map(loadPerson));
  const models = new Map<string, CharacterModel>();
  const missing: string[] = [];
  results.forEach((result, index) => {
    const name = names[index]!;
    if (result.status === 'fulfilled') models.set(name, result.value);
    else missing.push(name);
  });
  if (missing.length === 0) return models;
  console.warn(`Using the earlier models of: ${missing.join(', ')}`);
  try {
    for (const [name, model] of await loadFile(charactersUrl)) {
      if (missing.includes(name)) models.set(name, model);
      else model.dispose();
    }
  } catch (error) {
    // Better some people than none.
    if (models.size === 0) throw error;
    console.warn('The earlier models could not be loaded either.', error);
  }
  return models;
}

export function disposeCharacters(models: Map<string, CharacterModel>): void {
  for (const model of models.values()) model.dispose();
}
