/** Three.js needs WebGL 2, which can be missing or disabled. */
export function isWebGLAvailable(
  createCanvas = () => document.createElement('canvas'),
): boolean {
  try {
    const context = createCanvas().getContext('webgl2');
    // Browsers limit the number of live contexts, so release this one.
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}
