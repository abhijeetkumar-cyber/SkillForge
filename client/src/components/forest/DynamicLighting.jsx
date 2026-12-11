// useEffect builds and frees the reflection light; useMemo makes objects once; useRef holds the lights.
import { useEffect, useMemo, useRef } from 'react';
// useFrame runs code on every frame; useThree gives the scene and the renderer.
import { useFrame, useThree } from '@react-three/fiber';
// three.js helpers.
import {
  BackSide,
  BufferAttribute,
  Color,
  FogExp2,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  Vector3,
} from 'three';
// The places and the colours.
import { CHAPTERS } from '@/components/forest/forestStory';
import { FOREST_COLORS, skyUniforms } from '@/components/forest/forestMaterials';
// The path (the shadow box and the small light near the path follow the camera's travel point).
import { getForestPath } from '@/components/forest/forestPath';

// Where the warm key light comes from: behind the forest and a little to the left, so every trunk
// and leaf gets a champagne edge and long soft shadows reach toward the camera.
const SUN_DIRECTION = new Vector3(-0.3, 0.55, -0.78).normalize();
// Where the cool fill comes from: the camera side, low, so the dark side of things is not pure black.
const FILL_DIRECTION = new Vector3(0.45, 0.6, 1).normalize();

// The colours of the air (fog and horizon) through the story.
const AIR = {
  // Before the intro: almost black green.
  dark: new Color('#0a1310'),
  // After the intro: a deep warm grey-green haze in the distance.
  dusk: new Color('#26302a'),
  // As the places light up: a little warmer and lighter.
  lit: new Color('#353a2f'),
  // The finale: the warm light over the whole forest.
  finale: new Color('#454536'),
};

/**
 * A small sky drawn in code for reflections: dark overhead, a warm band at the horizon, and a
 * champagne glow toward the sun. It is turned once into a reflection light (scene.environment),
 * so the serpent's scales, the sculptures and the water have soft, believable highlights.
 */
function makeReflectionScene() {
  const geometry = new SphereGeometry(10, 32, 16);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const top = new Color('#0b1612');
  const horizon = new Color('#3b3a2d');
  const sun = new Color('#d9bf8f');
  const color = new Color();
  const direction = new Vector3();
  for (let index = 0; index < position.count; index += 1) {
    direction.fromBufferAttribute(position, index).normalize();
    // Dark overhead and below, warm at the horizon.
    color.copy(horizon).lerp(top, Math.min(1, Math.abs(direction.y) * 1.8));
    // The bright warm patch where the sun is.
    color.lerp(sun, Math.max(0, direction.dot(SUN_DIRECTION)) ** 6);
    colors.set([color.r, color.g, color.b], index * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const material = new MeshBasicMaterial({ vertexColors: true, side: BackSide });
  const scene = new Scene();
  scene.add(new Mesh(geometry, material));
  return { scene, geometry, material };
}

/**
 * The light of the forest. Few real lights, so it stays fast:
 *   - the key: one warm directional light from behind (a champagne edge light), with soft shadows;
 *     its shadow box follows the camera's travel point;
 *   - a cool fill from the camera side, and a dim sky and ground light (hemisphere);
 *   - a reflection light made once from a small code-drawn sky (no image files);
 *   - two place lights, moved to the place on screen and the one before it (a pool, not one per place);
 *   - a small warm light over the path ahead of the camera, so the ground near it reads in the dark;
 * "dawn" (the intro) is the lighting slowly finding the forest: every light, the sky haze and the
 * reflections grow with it. The air goes from almost black to a warm haze in the distance, so the
 * foreground stays dark and the depth glows. Every change is eased: nothing ever flashes.
 */
export default function DynamicLighting({ state, shadows }) {
  const scene = useThree((three) => three.scene);
  const gl = useThree((three) => three.gl);
  const sunRef = useRef(null);
  const fillRef = useRef(null);
  const hemiRef = useRef(null);
  const placeLightRefs = [useRef(null), useRef(null)];
  const lanternRef = useRef(null);
  const tools = useMemo(() => {
    const fog = new FogExp2(FOREST_COLORS.night, 0.05);
    return {
      fog,
      air: new Color(FOREST_COLORS.night),
      background: new Color(FOREST_COLORS.night),
      sunTarget: new Object3D(),
      head: new Vector3(),
      colors: CHAPTERS.map((chapter) => new Color(chapter.light)),
      // The air colour of each place (its "mood"), and the colour mixed this frame.
      moods: CHAPTERS.map((chapter) => new Color(chapter.mood)),
    };
  }, []);

  // The reflection light: made once from the code-drawn sky, freed on unmount.
  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const reflection = makeReflectionScene();
    const target = generator.fromScene(reflection.scene, 0.04);
    generator.dispose();
    reflection.geometry.dispose();
    reflection.material.dispose();
    scene.environment = target.texture;
    scene.environmentIntensity = 0;
    return () => {
      if (scene.environment === target.texture) scene.environment = null;
      target.dispose();
    };
  }, [gl, scene]);

  useFrame(() => {
    const { length, curve } = getForestPath();
    const ambient = Math.min(state.ambient, 1.4);
    const lit = Math.min(ambient, 1);
    const dawn = state.dawn;

    // The air: almost black before the intro, a warm deep haze after it, lighter as places light up.
    tools.air.copy(AIR.dark).lerp(AIR.dusk, dawn).lerp(AIR.lit, lit * 0.7 * dawn).lerp(AIR.finale, state.finale * 0.7);
    // Each feature has its own air: while a place is shown, the haze takes its mood colour
    // (warm amber for learning paths, cool sage for checked learning, deep emerald for trainers ...).
    // The reveal number eases in and out, so the change between two features is a slow blend.
    if (state.focus >= 0) tools.air.lerp(tools.moods[state.focus], state.reveal * 0.55 * dawn * (1 - state.finale));
    tools.fog.color.copy(tools.air);
    // Thick at the start, clearer as the light finds the forest, clearest high in the finale.
    tools.fog.density = (MathUtils.lerp(0.06, 0.032, dawn) - lit * 0.006) * (1 - state.finale * 0.5);
    tools.background.copy(tools.air);
    if (scene.fog !== tools.fog) scene.fog = tools.fog;
    if (scene.background !== tools.background) scene.background = tools.background;

    // The sky dome: the horizon is the air colour; overhead is darker; the sun haze grows with the light.
    skyUniforms.uHorizon.value.copy(tools.air);
    skyUniforms.uTop.value.copy(tools.air).multiplyScalar(0.32);
    skyUniforms.uSunStrength.value = dawn * (0.55 + lit * 0.35 + state.finale * 0.2);

    // The reflections grow with the light.
    scene.environmentIntensity = dawn * (0.28 + lit * 0.17);

    // The camera's travel point on the path (the shadow box and the small warm light follow it).
    curve.getPointAt(Math.min(1, Math.max(0, (state.travel ?? 0) / length)), tools.head);

    // The warm key light: it grows with the intro and with each lit place; its shadow box stays on the travel point.
    const sun = sunRef.current;
    if (sun) {
      sun.intensity = dawn * (1.3 + lit * 1.1 + state.finale * 0.4);
      sun.position.copy(tools.head).addScaledVector(SUN_DIRECTION, 45);
      tools.sunTarget.position.copy(tools.head);
      tools.sunTarget.updateMatrixWorld();
    }
    // The cool fill and the sky light stay low: the front of things is shadowed, not lit.
    if (fillRef.current) {
      fillRef.current.intensity = (0.05 + 0.3 * dawn) * (0.7 + lit * 0.5);
      fillRef.current.position.copy(tools.head).addScaledVector(FILL_DIRECTION, 30);
    }
    if (hemiRef.current) hemiRef.current.intensity = (0.08 + 0.55 * dawn) * (0.7 + lit * 0.6);

    // The two place lights: on the place on screen, and on the one before it.
    const focus = state.focus;
    [focus, focus - 1].forEach((index, slot) => {
      const light = placeLightRefs[slot].current;
      if (!light) return;
      if (index < 0) {
        light.intensity = 0;
        return;
      }
      const chapter = CHAPTERS[index];
      // A little toward the path from the middle of the place, so it lights the front of the sculpture.
      light.position.set(chapter.center[0] * 0.8 + chapter.stop[0] * 0.2, 3.4, chapter.center[1] + 1.5);
      light.color.copy(tools.colors[index]);
      light.intensity = state.places[index].lit * 38;
    });

    // A small warm light over the path just ahead of the camera, so the ground near it is never black.
    if (lanternRef.current) {
      lanternRef.current.position.set(tools.head.x, 1.5, tools.head.z - 1.5);
      lanternRef.current.intensity = 0.4 + 2.2 * dawn;
    }
  });

  return (
    <group>
      <hemisphereLight ref={hemiRef} args={['#3e5147', '#0b1512', 0.1]} />
      <directionalLight
        ref={sunRef}
        color={FOREST_COLORS.moonLight}
        intensity={0}
        target={tools.sunTarget}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-near={1}
        shadow-camera-far={100}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
        shadow-intensity={0.85}
      />
      <directionalLight ref={fillRef} color="#9fb8ad" intensity={0} target={tools.sunTarget} />
      <primitive object={tools.sunTarget} />
      {placeLightRefs.map((ref, slot) => (
        <pointLight key={slot} ref={ref} intensity={0} distance={22} decay={2} />
      ))}
      <pointLight ref={lanternRef} color="#e8dcc0" intensity={0} distance={6} decay={2} />
    </group>
  );
}
