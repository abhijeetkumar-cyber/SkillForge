// useEffect puts new sky colours on the shader; useState keeps one uniforms object for the material.
import { useEffect, useState } from 'react';
// useThree gives the scene (for its fog) and invalidate (one new frame when the world draws on demand).
import { useThree } from '@react-three/fiber';
// BackSide draws the inside of the sphere (we look at it from inside).
import { BackSide, Color } from 'three';
// The world colours: the sky top and horizon.
import { WORLD_COLORS } from '@/components/world/toon';

// The two sky colours, as hex text for three.js.
const SKY = { top: WORLD_COLORS.skyTop, horizon: WORLD_COLORS.skyHorizon };

// The sky shader: a soft blend from the horizon colour to the top colour, by height.
const vertexShader = `
  varying float vHeight;
  void main() {
    vHeight = normalize(position).y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = `
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  varying float vHeight;
  void main() {
    float mixAmount = smoothstep(-0.1, 0.55, vHeight);
    gl_FragColor = vec4(mix(horizonColor, topColor, mixAmount), 1.0);
  }
`;

/**
 * A huge sphere round the world, painted from a light champagne horizon to a forest green top.
 * The fog takes the horizon colour, so far islands fade into the sky.
 */
export default function SkyDome() {
  const sky = SKY;
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  // One uniforms object for the life of the material: three.js reads it when it builds the shader.
  // It holds the two sky colours.
  const [uniforms] = useState(() => ({ topColor: { value: new Color(sky.top) }, horizonColor: { value: new Color(sky.horizon) } }));

  // Once: give the fog the horizon colour and draw one new frame
  // (with less motion the world draws only on demand).
  useEffect(() => {
    uniforms.topColor.value.set(sky.top);
    uniforms.horizonColor.value.set(sky.horizon);
    scene.fog?.color.set(sky.horizon);
    invalidate();
  }, [sky, uniforms, scene, invalidate]);

  return (
    // depthWrite off and fog off: the sky is always behind everything and never fades.
    <mesh scale={450} renderOrder={-1}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial
        side={BackSide}
        depthWrite={false}
        fog={false}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
      />
    </mesh>
  );
}
