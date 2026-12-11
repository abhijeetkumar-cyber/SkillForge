/**
 * Tells whether the browser can draw WebGL (the 3D course ladder and the forest homepage need it).
 * The answer is asked once and remembered, because making a test canvas costs time.
 */

// null until the first question; then true or false.
let webglAnswer = null;

/** true when the browser can draw WebGL. */
export function hasWebGL() {
  // Give the remembered answer after the first question.
  if (webglAnswer !== null) return webglAnswer;
  try {
    // A canvas that is never shown, only asked for a WebGL drawing context.
    const canvas = document.createElement('canvas');
    // WebGL 2 first, then WebGL 1. Either one is enough for three.js.
    webglAnswer = Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    // Some browsers throw when WebGL is turned off: then there is no 3D.
    webglAnswer = false;
  }
  return webglAnswer;
}
