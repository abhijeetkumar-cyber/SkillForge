// useRef counts frames for the speed check; useState places the travel point once.
import { useRef, useState } from 'react';
// Canvas makes the WebGL drawing area; useFrame and useThree reach the render loop.
import { Canvas, useFrame, useThree } from '@react-three/fiber';
// Drops the one known console notice of React Three Fiber 9 (THREE.Clock).
import '@/components/world/threeConsole';
// The parts of the forest.
import CameraController from '@/components/forest/CameraController';
import DynamicLighting from '@/components/forest/DynamicLighting';
import FeatureLocation from '@/components/forest/FeatureLocation';
import FireflySystem from '@/components/forest/FireflySystem';
import ForestEnvironment from '@/components/forest/ForestEnvironment';
import SnakePath from '@/components/forest/SnakePath';
// The places, and the travel point at the start of the path.
import { CHAPTERS } from '@/components/forest/forestStory';
import { placeTravel } from '@/components/forest/forestTimeline';

/** The settings of each quality level. "low" is for phones and slow devices. */
const QUALITY = {
  high: { dpr: [1, 1.75], shadows: true, fireflies: 320 },
  low: { dpr: [1, 1.25], shadows: false, fireflies: 160 },
};

/**
 * A speed check: if the first 2 seconds of drawing run under about 40 frames a second,
 * draw fewer pixels (device pixel ratio 1). It changes the setting once and then stops.
 */
function FrameRateGuard() {
  const setDpr = useThree((three) => three.setDpr);
  const watch = useRef({ frames: 0, time: 0, done: false });
  useFrame((_, delta) => {
    const record = watch.current;
    if (record.done) return;
    record.frames += 1;
    record.time += delta;
    if (record.time < 2) return;
    record.done = true;
    if (record.frames / record.time < 40) setDpr(1);
  });
  return null;
}

/**
 * The whole 3D forest (loaded lazily by ForestJourney, in its own file, so three.js downloads
 * after the page text). It only draws what the story numbers say; GSAP changes those numbers.
 *
 * state: the shared story numbers. quality: "high" or "low". active: false stops drawing
 * (the forest is off screen). onSelect(index): a place was clicked. onReady(three): the scene is made.
 */
export default function ForestScene({ state, quality, active, onSelect, onReady }) {
  const settings = QUALITY[quality] ?? QUALITY.high;
  // The camera's travel point starts at the start of the path until the story moves it (once, before the first frame).
  useState(() => placeTravel(state));
  return (
    <Canvas
      dpr={settings.dpr}
      shadows={settings.shadows ? 'percentage' : false}
      frameloop={active ? 'always' : 'never'}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [-5, 10, 24], fov: 45, near: 0.3, far: 600 }}
      onCreated={(three) => onReady?.(three)}
    >
      <DynamicLighting state={state} shadows={settings.shadows} />
      <CameraController state={state} animate />
      <ForestEnvironment state={state} quality={quality} animate />
      <SnakePath state={state} animate />
      {CHAPTERS.map((chapter, index) => (
        <FeatureLocation key={chapter.id} chapter={chapter} place={state.places[index]} index={index} onSelect={onSelect} animate />
      ))}
      <FireflySystem state={state} count={settings.fireflies} animate />
      <FrameRateGuard />
    </Canvas>
  );
}
