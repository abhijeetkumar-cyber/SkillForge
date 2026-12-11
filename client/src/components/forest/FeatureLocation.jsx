// useRef holds the glows; useState keeps the pointer hover.
import { useRef, useState } from 'react';
// useFrame runs code on every frame.
import { useFrame } from '@react-three/fiber';
// Additive blending makes glows add light.
import { AdditiveBlending } from 'three';
// The soft dot texture.
import { getSparkTexture } from '@/components/world/sparkTexture';
// The sculpture of each kind, and the rising motes.
import { SET_PIECES } from '@/components/forest/FeatureSetPieces';
import FeatureReveal from '@/components/forest/FeatureReveal';
// The torch cursor's label for a 3D place ("Discover").
import { setSceneHint } from '@/components/cursor/cursorBus';

/**
 * One feature place in the forest: its sculpture, turned to face the path, with the light that
 * spreads from it (a soft glow in the air and a pool of light on the ground, both growing with
 * place.lit, in the place's own light colour) and the rising motes. A click (or tap) on the place
 * asks the page to go to it.
 *
 * chapter: the place (forestStory.js). place: its story numbers { lit, spark }.
 * onSelect(index): called on click. index: the place number.
 */
export default function FeatureLocation({ chapter, place, index, onSelect, animate }) {
  const airRef = useRef(null);
  const poolRef = useRef(null);
  const [hovered, setHovered] = useState(false);
  const SetPiece = SET_PIECES[chapter.kind];
  const [x, z] = chapter.center;
  // Face the path: the sculpture's front (+z) turns toward the stop.
  const turn = Math.atan2(chapter.stop[0] - x, chapter.stop[1] - z);

  useFrame(() => {
    // The light spreads out from a small glow to a wide pool (slow start, never a flash).
    const spread = place.lit ** 0.7;
    const boost = hovered ? 1.12 : 1;
    if (airRef.current) {
      airRef.current.scale.setScalar(2 + spread * 7 * boost);
      airRef.current.material.opacity = 0.16 * place.lit * boost;
    }
    if (poolRef.current) {
      poolRef.current.scale.setScalar(3 + spread * 9 * boost);
      poolRef.current.material.opacity = 0.3 * place.lit * boost;
    }
  });

  return (
    <group position={[x, 0, z]}>
      <group rotation={[0, turn, 0]}>
        <SetPiece place={place} color={chapter.light} animate={animate} />
      </group>
      {/* The glow in the air over the place. */}
      <sprite ref={airRef} position={[0, 2.8, 0]}>
        <spriteMaterial map={getSparkTexture()} color={chapter.light} transparent opacity={0} blending={AdditiveBlending} depthWrite={false} />
      </sprite>
      {/* The pool of light on the ground. */}
      <mesh ref={poolRef} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={getSparkTexture()} color={chapter.light} transparent opacity={0} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      <FeatureReveal place={place} color={chapter.light} seed={index * 97 + 13} animate={animate} />
      {/* A clear column over the place that takes the click (bigger than the sculpture, so it is easy to hit). */}
      <mesh
        position={[0, 3, 0]}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(index);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
          setSceneHint('Discover');
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = '';
          setSceneHint(null);
        }}
      >
        <cylinderGeometry args={[5, 5, 6, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
