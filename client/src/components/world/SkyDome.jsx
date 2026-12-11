// BackSide draws the inside of the sphere (we look at it from inside).
import { BackSide, Color } from 'three';
// The sky colours.
import { WORLD_COLORS } from '@/components/world/toon';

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

/** A huge sphere round the world, painted from a light champagne horizon to a forest green top. */
export default function SkyDome() {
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
        uniforms={{ topColor: { value: new Color(WORLD_COLORS.skyTop) }, horizonColor: { value: new Color(WORLD_COLORS.skyHorizon) } }}
      />
    </mesh>
  );
}
