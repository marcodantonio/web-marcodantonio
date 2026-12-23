/** More pixels cost a lot and the eye does not see them. */
const SHARP = 2;
/** Milliseconds of a frame on a device that is too slow. */
const SLOW = 26;

/** False when the browser cannot draw in 3D. Three.js would write errors to the console. */
export function has3d() {
  const context = document.createElement("canvas").getContext("webgl2");

  context?.getExtension("WEBGL_lose_context")?.loseContext();

  return Boolean(context);
}

/** Screen pixels for one CSS pixel. A slow device gets fewer, step by step. `onLeast` runs when fewer pixels did not help. */
export function createSharpness(onChange: () => void, onLeast?: () => void) {
  let ratio = Math.min(window.devicePixelRatio, SHARP);
  let sampled = 0;
  let slow = 0;

  return {
    get ratio() {
      return ratio;
    },
    /** Takes the milliseconds of each frame. */
    watch(elapsed: number) {
      if (elapsed >= 200 || ++sampled <= 40) {
        return;
      }

      slow = slow * 0.96 + elapsed * 0.04;

      if (slow <= SLOW || sampled <= 130) {
        return;
      }

      sampled = slow = 0;

      if (ratio > 1) {
        ratio = Math.max(1, ratio - 0.35);
        onChange();
      } else {
        onLeast?.();
      }
    },
  };
}
