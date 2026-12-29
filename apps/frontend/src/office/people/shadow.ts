import { BufferGeometry, Float32BufferAttribute } from 'three';

/** Where the office sun throws shadows, seen from above. */
const AWAY_FROM_SUN = [0.648, -0.762] as const;
const SIDES = 28;

interface Blob {
  /** Distance of the middle from the feet, away from the sun. */
  shift: number;
  length: number;
  width: number;
  strength: number;
}

const BLOBS: readonly Blob[] = [
  // The body's shadow on the floor, then the darker spot around the feet.
  { shift: 0.5, length: 0.78, width: 0.27, strength: 0.3 },
  { shift: 0.02, length: 0.34, width: 0.3, strength: 0.42 },
];

/** How dark a blob is from its middle to its edge. */
const FADE = [
  [0, 1],
  [0.35, 0.86],
  [0.62, 0.45],
  [0.84, 0.12],
  [1, 0],
] as const;

/**
 * A soft shadow lying on the floor. It costs a few hundred triangles for
 * everyone together and can move without redrawing the office's shadows.
 */
export function createShadowGeometry(): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  const [ax, az] = AWAY_FROM_SUN;
  BLOBS.forEach(({ shift, length, width, strength }, layer) => {
    const first = positions.length / 3;
    for (const [reach, darkness] of FADE) {
      for (let i = 0; i < SIDES; i++) {
        const angle = (i / SIDES) * Math.PI * 2;
        const along = shift + Math.cos(angle) * reach * length;
        const across = Math.sin(angle) * reach * width;
        positions.push(
          ax * along - az * across,
          layer * 0.002,
          az * along + ax * across,
        );
        colours.push(0.1, 0.07, 0.05, strength * darkness);
      }
    }
    for (let ring = 0; ring < FADE.length - 1; ring++) {
      for (let i = 0; i < SIDES; i++) {
        const next = (i + 1) % SIDES;
        const a = first + ring * SIDES + i;
        const b = first + ring * SIDES + next;
        const c = a + SIDES;
        const d = b + SIDES;
        if (ring > 0) indices.push(a, b, d);
        indices.push(a, d, c);
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 4));
  geometry.setIndex(indices);
  return geometry;
}
