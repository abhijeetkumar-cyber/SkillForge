// CanvasTexture turns a small canvas drawing into a texture; RepeatWrapping lets a texture scroll;
// Color and Vector3 hold the sky values that the lighting writes and the sky dome reads.
import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace, Vector3 } from 'three';

/**
 * Shared material helpers of the forest:
 *   - wind: one time value that every swaying plant reads in its vertex shader (cheap: no CPU work
 *     per plant, so hundreds of instanced trees can sway);
 *   - the path trail: the path glows warm behind the snake;
 *   - small textures drawn in code (no image files to download).
 */

/** The wind clock, shared by every swaying material. The scene adds the frame time to it. */
export const windUniforms = { uWindTime: { value: 0 } };

/**
 * Makes a standard material sway in the wind. The sway grows with the height of each vertex
 * (the base stays put), and each plant gets its own phase from its place in the forest.
 *   <meshStandardMaterial onBeforeCompile={addWind(0.08)} customProgramCacheKey={() => 'wind'} />
 */
export function addWind(strength = 0.06) {
  return (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 windBase = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 windBase = vec3(0.0);
        #endif
        float windPhase = uWindTime * 1.3 + windBase.x * 0.35 + windBase.z * 0.27;
        float windLift = max(position.y + 0.5, 0.0);
        transformed.x += sin(windPhase) * ${strength.toFixed(3)} * windLift;
        transformed.z += cos(windPhase * 0.8) * ${(strength * 0.6).toFixed(3)} * windLift;`,
      );
  };
}

/**
 * The glowing trail on the path. The path geometry has an "aDist" value per vertex (its distance
 * along the path) and an "aEdge" value (0 on the left edge, 1 on the right); the trail glows where aDist is behind the travel point, and brighter where the path
 * boost is on (uBoost). Returns the onBeforeCompile function and the uniforms to change each frame.
 */
export function makeTrailPatch() {
  const uniforms = { uHead: { value: 0 }, uBoost: { value: 0 } };
  const onBeforeCompile = (shader) => {
    shader.uniforms.uHead = uniforms.uHead;
    shader.uniforms.uBoost = uniforms.uBoost;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDist;\nattribute float aEdge;\nvarying float vDist;\nvarying float vEdge;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDist = aDist;\nvEdge = aEdge;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHead;\nuniform float uBoost;\nvarying float vDist;\nvarying float vEdge;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float trailBehind = 1.0 - smoothstep(uHead - 2.5, uHead + 0.6, vDist);
        float trailAhead = (1.0 - smoothstep(uHead, uHead + 16.0, vDist)) * uBoost;
        float trailMiddle = 1.0 - abs(vEdge - 0.5) * 1.6;
        // A soft champagne light on the trodden earth (never orange, never bright).
        totalEmissiveRadiance += vec3(0.78, 0.64, 0.42) * max(trailBehind * 0.06, trailAhead * 0.11) * trailMiddle;`,
      );
  };
  return { uniforms, onBeforeCompile };
}

// Each texture below is made once and shared.
let shaftTexture = null;
let waterTexture = null;

/** A tall soft beam: clear at the top, brightest in the upper part, still faintly there where it meets the ground. For the sun shafts. */
export function getShaftTexture() {
  if (shaftTexture) return shaftTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  // Bright in the middle of the width, clear at the sides.
  const across = context.createLinearGradient(0, 0, 32, 0);
  across.addColorStop(0, 'rgba(255,255,255,0)');
  across.addColorStop(0.5, 'rgba(255,255,255,1)');
  across.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = across;
  context.fillRect(0, 0, 32, 128);
  // Fade the top and the bottom with a mask.
  context.globalCompositeOperation = 'destination-in';
  const down = context.createLinearGradient(0, 0, 0, 128);
  down.addColorStop(0, 'rgba(0,0,0,0)');
  down.addColorStop(0.25, 'rgba(0,0,0,1)');
  down.addColorStop(0.8, 'rgba(0,0,0,0.55)');
  down.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = down;
  context.fillRect(0, 0, 32, 128);
  shaftTexture = new CanvasTexture(canvas);
  shaftTexture.colorSpace = SRGBColorSpace;
  return shaftTexture;
}

/**
 * Thin glints on dark still water. The texture repeats, so moving its offset makes the water flow.
 * It is used as a light map of the water (emissive), so only the glints add light.
 */
export function getWaterTexture() {
  if (waterTexture) return waterTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  // Black: no light from the water itself.
  context.fillStyle = '#000000';
  context.fillRect(0, 0, 64, 128);
  // Short faint glints at fixed places (a fixed pattern looks the same on every visit).
  context.fillStyle = 'rgba(255,240,210,0.55)';
  const streaks = [
    [6, 10, 10], [30, 4, 14], [48, 30, 9], [14, 52, 12], [40, 70, 11], [4, 90, 8], [24, 104, 15], [52, 112, 7],
  ];
  streaks.forEach(([x, y, height]) => context.fillRect(x, y, 1, height));
  waterTexture = new CanvasTexture(canvas);
  waterTexture.colorSpace = SRGBColorSpace;
  waterTexture.wrapS = RepeatWrapping;
  waterTexture.wrapT = RepeatWrapping;
  return waterTexture;
}

/**
 * The sky values. DynamicLighting writes them every frame (from the story numbers); the sky dome in
 * ForestEnvironment reads them in its shader. The horizon colour is the fog colour, so far trees
 * melt into the sky with no seam.
 */
export const skyUniforms = {
  // The colour high overhead (deep green-black).
  uTop: { value: new Color('#070d0b') },
  // The colour at the horizon (the same as the fog).
  uHorizon: { value: new Color('#0b1512') },
  // The warm haze round the low sun.
  uSunColor: { value: new Color('#c6a875') },
  // The direction toward the sun (low, ahead of the camera, a little to the left).
  uSunDirection: { value: new Vector3(-0.32, 0.16, -1).normalize() },
  // How strong the sun haze is (0 none, 1 full).
  uSunStrength: { value: 0 },
};

/**
 * The forest colours: deep pine greens and near-black for the forest, champagne and ivory for the
 * light. The same family as the pine, champagne, ivory and sage tokens in index.css.
 */
export const FOREST_COLORS = {
  // The darkest air and the first sky.
  night: '#0b1512',
  // The air as the forest gets lit.
  nightLit: '#102b24',
  // The forest floor and its lighter patches.
  ground: '#141e18',
  groundLight: '#1b281f',
  // Moss and low plants.
  moss: '#2a4332',
  mossLight: '#3a5541',
  // Pine needles, dark and darker.
  pine: '#18332a',
  pineDark: '#10241e',
  // Broad leaves.
  leaf: '#1f3d30',
  leafTeal: '#1a362f',
  // Bark, trodden earth and stone.
  trunk: '#2b221c',
  path: '#2c2820',
  rock: '#373f3a',
  // The champagne light and its brighter gold.
  amber: '#c6a875',
  gold: '#d9bf8f',
  // A cool sage glow and an ivory light.
  glowGreen: '#a9cdb8',
  teal: '#e8dcc0',
  // Ivory, and the warm low sunlight.
  moon: '#f2efe6',
  moonLight: '#f1d9aa',
};
