import type { Point } from "./world.ts";

/** The race track: the points of its middle line, and the point where a lap starts. */
export type Track = { line: Point[]; start: number };

/** The race ends after this many laps. */
export const LAPS = 2;
/** The track has this many parts, and a lap needs all of them in order. So nobody takes a short cut. */
const PARTS = 16;

/** The nearest point of the middle line, and the meters to it. */
export function trackAt({ line }: Track, x: number, z: number) {
  let [index, far] = [0, Infinity];

  line.forEach(([a, b], i) => {
    const away = Math.hypot(a - x, b - z);

    if (away < far) {
      [index, far] = [i, away];
    }
  });

  return { index, far };
}

/** Direction of the race at a point of the line. */
export function directionAt({ line }: Track, index: number) {
  const [[ax, az], [bx, bz]] = [line[index % line.length], line[(index + 1) % line.length]];

  return Math.atan2(bx - ax, bz - az);
}

/** Counts laps. It takes the place of the car on the line, and it is done after the last lap. */
export function createLaps({ line, start }: Track, laps = LAPS) {
  let part = 0;

  return {
    get lap() {
      return Math.min(laps, Math.floor(part / PARTS) + 1);
    },
    get done() {
      return part >= laps * PARTS;
    },
    pass(index: number) {
      const now = Math.floor((((index - start + line.length) % line.length) / line.length) * PARTS);

      if (now === (part + 1) % PARTS) {
        part++;
      }
    },
  };
}
