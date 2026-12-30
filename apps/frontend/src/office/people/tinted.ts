import { BufferAttribute, type BufferGeometry } from 'three';

/** Gives a whole shape one colour, for materials that use vertex colours. */
export function tinted(
  geometry: BufferGeometry,
  colour: readonly [r: number, g: number, b: number, a: number],
) {
  const { count } = geometry.getAttribute('position');
  const colours = Array.from({ length: count }, () => colour).flat();
  return geometry.setAttribute(
    'color',
    new BufferAttribute(new Float32Array(colours), 4),
  );
}
