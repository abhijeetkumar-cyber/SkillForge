/**
 * The shared values of the landing page's torch cursor. A 3D place writes its hover label here,
 * and TorchCursor reads it. The serpent of the forest does not read the cursor (it never follows it).
 * One plain object (not React state). It only has values while TorchCursor is on screen (the
 * landing page, a mouse, a desktop); anywhere else active stays false.
 */
export const cursorBus = {
  // true while the torch shows (a mouse is over the page and the torch is not hidden).
  active: false,
  // The label of the 3D place under the pointer ("Discover"), or null.
  sceneHint: null,
  // TorchCursor puts a function here that checks the spot under the pointer again.
  listener: null,
};

/** A 3D place was entered (text) or left (null): the cursor shows or drops its label at once. */
export function setSceneHint(text) {
  cursorBus.sceneHint = text;
  cursorBus.listener?.();
}
