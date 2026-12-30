// Writes characters as a binary glTF 2.0 file, readable by common 3D tools.

import type { Vec } from './shapes.ts';
import { BONES, type BoneName, type Pose } from './skeleton.ts';
import type { Surface } from './sculpture.ts';

export interface FinishedCharacter {
  name: string;
  scale: number;
  joints: Record<BoneName, Vec>;
  pose: Pose;
  full: Surface;
  simple: Surface;
}

const FLOAT = 5126;
const BYTE = 5120;
const UNSIGNED_BYTE = 5121;
const UNSIGNED_SHORT = 5123;

export function writeGlb(characters: readonly FinishedCharacter[]): Buffer {
  const chunks: Buffer[] = [];
  let length = 0;
  const bufferViews: object[] = [];
  const accessors: object[] = [];
  const nodes: Record<string, unknown>[] = [];
  const meshes: object[] = [];
  const skins: object[] = [];
  const roots: number[] = [];

  const store = (
    data: ArrayBufferView,
    count: number,
    description: object,
    target?: number,
    byteStride?: number,
  ) => {
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const padding = Buffer.alloc((4 - (bytes.length % 4)) % 4);
    bufferViews.push({
      buffer: 0,
      byteOffset: length,
      byteLength: bytes.length,
      ...(target && { target }),
      ...(byteStride && { byteStride }),
    });
    chunks.push(bytes, padding);
    length += bytes.length + padding.length;
    accessors.push({
      bufferView: bufferViews.length - 1,
      count,
      ...description,
    });
    return accessors.length - 1;
  };

  const addMesh = (name: string, surface: Surface, scale: number) => {
    const { corners, triangles } = surface;
    const count = corners.length;
    if (count > 65_535) throw new Error(`Too many corners: ${name}`);
    const position = new Float32Array(count * 3);
    const normal = new Int8Array(count * 4);
    const colour = new Uint16Array(count * 4).fill(65_535);
    const joints = new Uint8Array(count * 4);
    const weights = new Uint8Array(count * 4);
    corners.forEach((corner, i) => {
      position.set(
        corner.position.map((value) => value * scale),
        i * 3,
      );
      normal.set(
        corner.normal.map((value) => Math.round(value * 127)),
        i * 4,
      );
      colour.set(
        corner.colour.map((value) =>
          Math.round(Math.min(Math.max(value, 0), 1) * 65_535),
        ),
        i * 4,
      );
      const links = BONES.map(
        ([bone], index) => [index, corner.weights[bone] ?? 0] as const,
      )
        .filter(([, weight]) => weight > 0.004)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      const total = links.reduce((sum, [, weight]) => sum + weight, 0);
      let left = 255;
      links.forEach(([bone, weight], n) => {
        const share = Math.min(Math.round((weight / total) * 255), left);
        left -= share;
        joints[i * 4 + n] = bone;
        weights[i * 4 + n] = share;
      });
      weights[i * 4]! += left;
    });
    const axes = [0, 1, 2];
    const extent = (pick: (...values: number[]) => number) =>
      axes.map((axis) => {
        let result = position[axis]!;
        for (let i = axis; i < position.length; i += 3)
          result = pick(result, position[i]!);
        return result;
      });
    const VERTICES = 34962;
    const attributes = {
      POSITION: store(
        position,
        count,
        {
          componentType: FLOAT,
          type: 'VEC3',
          min: extent(Math.min),
          max: extent(Math.max),
        },
        VERTICES,
      ),
      NORMAL: store(
        normal,
        count,
        { componentType: BYTE, normalized: true, type: 'VEC3' },
        VERTICES,
        4,
      ),
      COLOR_0: store(
        colour,
        count,
        { componentType: UNSIGNED_SHORT, normalized: true, type: 'VEC4' },
        VERTICES,
      ),
      JOINTS_0: store(
        joints,
        count,
        { componentType: UNSIGNED_BYTE, type: 'VEC4' },
        VERTICES,
      ),
      WEIGHTS_0: store(
        weights,
        count,
        { componentType: UNSIGNED_BYTE, normalized: true, type: 'VEC4' },
        VERTICES,
      ),
    };
    const indices = store(
      Uint16Array.from(triangles),
      triangles.length,
      { componentType: UNSIGNED_SHORT, type: 'SCALAR' },
      34963,
    );
    meshes.push({ name, primitives: [{ attributes, indices, material: 0 }] });
    return meshes.length - 1;
  };

  for (const { name, scale, joints, pose, full, simple } of characters) {
    const first = nodes.length;
    const inverse = new Float32Array(BONES.length * 16);
    BONES.forEach(([bone, parent], i) => {
      const at = joints[bone].map((value) => value * scale);
      const from = parent ? joints[parent].map((v) => v * scale) : [0, 0, 0];
      nodes.push({
        name: `${name}-${bone}`,
        translation: at.map((value, axis) => value - from[axis]!),
        ...(pose[bone] && { rotation: pose[bone] }),
      });
      if (parent) {
        const index = BONES.findIndex(([other]) => other === parent);
        const node = nodes[first + index]!;
        ((node.children ??= []) as number[]).push(first + i);
      }
      inverse.set(
        [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -at[0]!, -at[1]!, -at[2]!, 1],
        i * 16,
      );
    });
    skins.push({
      name,
      skeleton: first,
      joints: BONES.map((_, i) => first + i),
      inverseBindMatrices: store(inverse, BONES.length, {
        componentType: FLOAT,
        type: 'MAT4',
      }),
    });
    const skin = skins.length - 1;
    const children = [first];
    for (const [suffix, surface] of [
      ['', full],
      ['-simple', simple],
    ] as const) {
      const mesh = addMesh(name + suffix, surface, scale);
      children.push(
        nodes.push({ name: `${name}-mesh${suffix}`, mesh, skin }) - 1,
      );
    }
    roots.push(nodes.push({ name, children }) - 1);
  }

  const json = Buffer.from(
    JSON.stringify({
      asset: {
        version: '2.0',
        generator: 'Joaology Office character sculptor',
        copyright: '2026 João Filipe, MIT License',
      },
      extensionsUsed: ['KHR_mesh_quantization'],
      extensionsRequired: ['KHR_mesh_quantization'],
      scene: 0,
      scenes: [{ nodes: roots }],
      nodes,
      meshes,
      skins,
      materials: [
        {
          name: 'matte',
          pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 },
        },
      ],
      accessors,
      bufferViews,
      buffers: [{ byteLength: length }],
    }),
  );
  const body = Buffer.concat(chunks);
  const text = Buffer.concat([
    json,
    Buffer.alloc((4 - (json.length % 4)) % 4, ' '),
  ]);
  const header = Buffer.alloc(20);
  header.write('glTF', 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + text.length + body.length, 8);
  header.writeUInt32LE(text.length, 12);
  header.write('JSON', 16);
  const divider = Buffer.alloc(8);
  divider.writeUInt32LE(body.length, 0);
  divider.write('BIN\0', 4);
  return Buffer.concat([header, text, divider, body]);
}
