import { canSail, COLUMN, heightAt, type Point, type World } from "./world.ts";

/** Blocks: from the boat nobody climbs higher than this. */
const LOW = 14;
/** Meters from the middle of the boat to its side. */
const SIDE = 1.6;
/** Meters that the boat moves to its place, and the longest way over the gangway. */
const [NEAR, GAP] = [7, 5.5];
/** Turns that the search tries. */
const TURNS = 16;

/** A place beside the land: where the boat lies, where the gangway starts, and where it ends. */
export type Berth = { at: Point; angle: number; edge: Point; land: Point };

const nearTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** The nearest low land that a visitor can walk on, or null. Bridges and cliffs are too high. */
export function landNear(world: World, [x, z]: Point, reach: number): Point | null {
  let best: Point | null = null;
  let least = reach;

  for (let a = -reach; a <= reach; a += COLUMN) {
    for (let b = -reach; b <= reach; b += COLUMN) {
      const far = Math.hypot(a, b);

      if (far < least) {
        const height = heightAt(world, x + a, z + b);

        if (height >= 0 && height <= LOW) {
          [least, best] = [far, [x + a, z + b]];
        }
      }
    }
  }

  return best;
}

/** Finds the best place beside the land. `fits` tells if the boat has space at a point with a turn. */
export function findBerth(world: World, from: Point, angle: number, fits: (x: number, z: number, turn: number) => boolean): Berth | null {
  const land = landNear(world, from, NEAR + GAP);
  let best: Berth | null = null;
  let least = Infinity;

  if (!land) {
    return null;
  }

  for (let a = -NEAR; a <= NEAR; a++) {
    for (let b = -NEAR; b <= NEAR; b++) {
      const at: Point = [from[0] + a, from[1] + b];

      // Not through a rock, and not farther than the land.
      if (!canSail(world, ...at) || !canSail(world, from[0] + a / 2, from[1] + b / 2) || Math.hypot(land[0] - at[0], land[1] - at[1]) > GAP + SIDE) {
        continue;
      }

      for (let n = 0; n < TURNS; n++) {
        const turn = angle + (n / TURNS) * Math.PI * 2;

        for (const side of [SIDE, -SIDE]) {
          const edge: Point = [at[0] + Math.cos(turn) * side, at[1] - Math.sin(turn) * side];
          const gap = Math.hypot(land[0] - edge[0], land[1] - edge[1]);
          const price = gap * 1.6 + Math.hypot(a, b) * 0.5 + Math.abs(nearTurn(turn - angle)) * 1.2;

          if (price < least && gap < GAP && fits(...at, turn)) {
            [least, best] = [price, { at, angle: turn, edge, land }];
          }
        }
      }
    }
  }

  return best;
}
