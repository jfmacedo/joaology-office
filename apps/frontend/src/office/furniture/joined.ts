import { Color, type BufferGeometry } from 'three';
import { assetFor } from './catalogue.ts';
import {
  COLOR_MAX,
  createAssetBuilder,
  toGeometry,
  type AssetMeshes,
  type Detail,
  type Finish,
  type MeshData,
} from './geometry.ts';
import type { Placement } from '@office/shared/office/placements.ts';

export type JoinedFinish = Exclude<Finish, 'accent'>;

/** One mesh in office coordinates that contains many different items. */
export interface JoinedMesh {
  finish: JoinedFinish;
  geometry: BufferGeometry;
}

/** One asset that is stored once and drawn in many places. */
export interface RepeatedMesh {
  finish: Finish;
  geometry: BufferGeometry;
  placements: readonly Placement[];
}

export interface FurnitureMeshes {
  joined: JoinedMesh[];
  repeated: RepeatedMesh[];
}

/**
 * Joining saves draw calls and repeating saves memory. Assets are repeated
 * when joining their copies would store more extra triangles than this.
 */
const MAX_EXTRA_TRIANGLES = 9_000;

interface PlacedMesh {
  data: MeshData;
  placement: Placement;
  tinted: boolean;
}

function join(meshes: readonly PlacedMesh[]): MeshData {
  const corners = meshes.reduce(
    (sum, { data }) => sum + data.positions.length / 3,
    0,
  );
  const joined: MeshData = {
    positions: new Float32Array(corners * 3),
    normals: new Int8Array(corners * 4),
    colors: new Uint16Array(corners * 4),
    index: new Uint32Array(
      meshes.reduce((sum, { data }) => sum + data.index.length, 0),
    ),
  };
  const color = new Color();
  let corner = 0;
  let entry = 0;
  for (const { data, placement, tinted } of meshes) {
    // Quarter turns keep every number exact.
    const cos = [1, 0, -1, 0][placement.turn]!;
    const sin = [0, 1, 0, -1][placement.turn]!;
    color.set(tinted ? placement.accent : '#ffffff');
    const count = data.positions.length / 3;
    for (let i = 0; i < count; i++) {
      const from3 = i * 3;
      const from4 = i * 4;
      const to3 = (corner + i) * 3;
      const to4 = (corner + i) * 4;
      const x = data.positions[from3]!;
      const z = data.positions[from3 + 2]!;
      joined.positions[to3] = placement.x + x * cos + z * sin;
      joined.positions[to3 + 1] = placement.y + data.positions[from3 + 1]!;
      joined.positions[to3 + 2] = placement.z - x * sin + z * cos;
      const nx = data.normals[from4]!;
      const nz = data.normals[from4 + 2]!;
      joined.normals[to4] = nx * cos + nz * sin;
      joined.normals[to4 + 1] = data.normals[from4 + 1]!;
      joined.normals[to4 + 2] = nz * cos - nx * sin;
      joined.colors[to4] = data.colors[from4]! * color.r;
      joined.colors[to4 + 1] = data.colors[from4 + 1]! * color.g;
      joined.colors[to4 + 2] = data.colors[from4 + 2]! * color.b;
      joined.colors[to4 + 3] = data.colors[from4 + 3] ?? COLOR_MAX;
    }
    for (let i = 0; i < data.index.length; i++) {
      joined.index[entry + i] = data.index[i]! + corner;
    }
    corner += count;
    entry += data.index.length;
  }
  return joined;
}

const triangles = (meshes: AssetMeshes) =>
  Object.values(meshes).reduce((sum, { index }) => sum + index.length / 3, 0);

/** Prepares furniture so that few meshes and little memory are needed. */
export function createFurnitureBuilder(detail: Detail) {
  const build = createAssetBuilder(detail);
  return (placements: readonly Placement[]): FurnitureMeshes => {
    const byAsset = new Map<string, Placement[]>();
    for (const placement of placements) {
      const copies = byAsset.get(placement.asset);
      if (copies) copies.push(placement);
      else byAsset.set(placement.asset, [placement]);
    }
    const groups = new Map<JoinedFinish, PlacedMesh[]>();
    const repeated: RepeatedMesh[] = [];
    for (const [id, copies] of byAsset) {
      const meshes = build(assetFor(id));
      const repeat =
        (copies.length - 1) * triangles(meshes) > MAX_EXTRA_TRIANGLES;
      for (const [key, data] of Object.entries(meshes)) {
        const finish = key as Finish;
        if (repeat) {
          repeated.push({
            finish,
            geometry: toGeometry(data),
            placements: copies,
          });
          continue;
        }
        const target = finish === 'accent' ? 'body' : finish;
        const group = groups.get(target) ?? [];
        groups.set(target, group);
        for (const placement of copies) {
          group.push({ data, placement, tinted: finish === 'accent' });
        }
      }
    }
    return {
      joined: [...groups].map(([finish, meshes]) => ({
        finish,
        geometry: toGeometry(join(meshes)),
      })),
      repeated,
    };
  };
}
