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

export interface CharacterModel {
  /** The joints and both versions of the body. */
  root: Object3D;
  full: SkinnedMesh;
  simple: SkinnedMesh;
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
    models.set(root.name, { root, full, simple });
  }
  return models;
}

export async function loadCharacters(): Promise<Map<string, CharacterModel>> {
  const { scene } = await new GLTFLoader().loadAsync(charactersUrl);
  scene.traverse((child) => {
    if (child instanceof Mesh && !Array.isArray(child.material)) {
      (child.material as { dispose: () => void }).dispose();
    }
  });
  return readCharacters(scene);
}

export function disposeCharacters(models: Map<string, CharacterModel>): void {
  for (const { full, simple } of models.values()) {
    full.geometry.dispose();
    simple.geometry.dispose();
    full.skeleton.dispose();
    simple.skeleton.dispose();
  }
}
