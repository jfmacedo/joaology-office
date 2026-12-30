import {
  ImageBitmapLoader,
  MeshLambertMaterial,
  MeshStandardMaterial,
  ShaderChunk,
  SRGBColorSpace,
  Texture,
} from 'three';

/**
 * Materials for characters that carry pictures of their colours and fine
 * relief. Both come from the same modelling file as the body.
 *
 * The red, green and blue of the vertex colours hold soft contact shading.
 * Their fourth channel holds how rough the surface is.
 */
export interface TexturedMaterials {
  full: MeshStandardMaterial;
  simple: MeshLambertMaterial;
  /** Loads the relief, which only the detailed body needs. */
  loadRelief: () => Promise<void>;
  dispose: () => void;
}

async function loadTexture(url: string): Promise<Texture> {
  const loader = new ImageBitmapLoader();
  loader.setOptions({
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  const texture = new Texture(await loader.loadAsync(url));
  texture.flipY = false;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Keeps small features, such as the eyes, clear when seen from far away. */
const SHARP_COLOUR = ShaderChunk.map_fragment.replace(
  'texture2D( map, vMapUv )',
  'texture2D( map, vMapUv, -1.0 )',
);

/** Cloth stays matte. Only smooth surfaces, such as the glasses, shine. */
const SHINE = `${ShaderChunk.lights_physical_fragment}
float shine = smoothstep( 0.72, 0.3, vColor.a );
material.specularColor *= shine;
material.specularColorBlended *= shine;
material.specularF90 *= shine;`;

export async function loadTexturedMaterials(
  colourUrl: string,
  reliefUrl: string,
): Promise<TexturedMaterials> {
  const map = await loadTexture(colourUrl);
  map.colorSpace = SRGBColorSpace;

  const simple = new MeshLambertMaterial({ map, vertexColors: true });
  simple.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      SHARP_COLOUR,
    );
  };

  const full = new MeshStandardMaterial({ map, vertexColors: true });
  full.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', SHARP_COLOUR)
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = roughness * vColor.a;',
      )
      .replace('#include <lights_physical_fragment>', SHINE);
  };

  let disposed = false;
  return {
    full,
    simple,
    loadRelief: async () => {
      const relief = await loadTexture(reliefUrl);
      if (disposed) relief.dispose();
      else {
        full.normalMap = relief;
        full.needsUpdate = true;
      }
    },
    dispose: () => {
      disposed = true;
      map.dispose();
      full.normalMap?.dispose();
      full.dispose();
      simple.dispose();
    },
  };
}
