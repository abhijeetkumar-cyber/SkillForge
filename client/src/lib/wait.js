/** Resolve after `ms` milliseconds. Mock services use it to imitate network time. */
// Use it with await:  await wait(500);  pauses that async function for half a second.
export function wait(ms) {
  // Make a Promise: an object that says "a result will come later".
  return new Promise((resolve) => {
    // After ms milliseconds, call resolve. That marks the Promise as done.
    setTimeout(resolve, ms);
  });
}
