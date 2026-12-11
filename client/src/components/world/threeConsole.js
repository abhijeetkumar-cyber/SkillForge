// setConsoleFunction is three.js's own hook: every log, warning and error of three.js goes through it.
import { setConsoleFunction } from 'three';

/*
 * React Three Fiber 9 (the newest stable version, 9.8.2) makes a THREE.Clock for each <Canvas>.
 * three.js r183 and later mark Clock as old and print "THREE.Clock: This module has been
 * deprecated" every time. Our code does not use Clock, and no stable Fiber version uses
 * THREE.Timer yet, so this one message is only noise in the console.
 *
 * This file drops exactly that message and sends every other three.js message to the console
 * as before. Remove it when @react-three/fiber uses THREE.Timer (version 10).
 * The two canvas files import it once, before their first <Canvas> renders.
 */

// The start of the one message to drop. three.js adds the "THREE." prefix itself.
const FIBER_CLOCK_NOTICE = 'THREE.Clock: This module has been deprecated';

// The hook gets the kind ('log', 'warn' or 'error'), the message and the extra values.
setConsoleFunction((kind, message, ...params) => {
  // The known Fiber notice: do nothing.
  if (kind === 'warn' && typeof message === 'string' && message.startsWith(FIBER_CLOCK_NOTICE)) return;
  // A stack trace object (three.js shader errors) prints as the error it holds, like three.js does.
  const [first] = params;
  if (first?.isStackTrace) {
    console[kind](first.getError(message));
    return;
  }
  // Everything else: the same console method and values as without the hook.
  console[kind](message, ...params);
});
