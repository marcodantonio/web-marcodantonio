import { between } from "@/lib/stage/config";
import type { Uniforms } from "@/lib/stage/uniforms";

/** Greetings that the last word tries between two visits of its own language. */
const GREETINGS = ["HELLO", "HOLA", "CIAO", "SALUT", "ALOHA"];

/** The word of the last chapter. `draw` puts a new word in the place of the old one. */
export function createWords(first: string, uniforms: Uniforms, still: boolean, draw: (word: string) => void) {
  let current = first;
  let home = first;
  let thanks = "";
  let chat = between(4, 7);
  let swapping = false;
  let atPeak: (() => void) | null = null;

  /** Scatters the blocks, changes something while they are apart, then gathers them. */
  function swap(change?: () => void) {
    if (still) {
      change?.();

      return;
    }

    // A swap that is already past its middle starts again; the change must not get lost.
    atPeak?.();
    atPeak = change ?? null;
    uniforms.uSwap.value = 0;
    swapping = true;
  }

  function spell(next: string) {
    if (next === current) {
      return;
    }

    current = next;
    swap(() => {
      draw(next);
    });
  }

  return {
    /** True while the blocks are apart. */
    get swapping() {
      return swapping;
    },
    setHome(next: string) {
      home = next;
      spell(next);
    },
    thank(next: string) {
      thanks = next;
      spell(next);
    },
    /** Greets in other languages, until the visitor writes a message. */
    greet(delta: number) {
      if (current === thanks || (chat -= delta) >= 0) {
        return;
      }

      chat = between(4, 8);
      const others = GREETINGS.filter((name) => name !== current);

      spell(current === home ? others[Math.floor(Math.random() * others.length)] : home);
    },
    update(delta: number) {
      if (!swapping) {
        return;
      }

      const { uSwap } = uniforms;

      uSwap.value = Math.min(1, uSwap.value + delta / 0.95);

      if (uSwap.value >= 0.5 && atPeak) {
        atPeak();
        atPeak = null;
      }

      if (uSwap.value === 1) {
        uSwap.value = 0;
        swapping = false;
      }
    },
  };
}

export type Words = ReturnType<typeof createWords>;
