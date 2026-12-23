/** Reads the map that `scripts/explore/build_world.py` makes, and finds the way on it. No Three.js, so Node can test it. */

/** The places of the map, in the order of the file. */
export const PLACES = ["welcome", "about", "projects", "path", "education", "skills", "tesla", "dance", "contact"] as const;
export type PlaceId = (typeof PLACES)[number];

/** Meters of one block, and of one column of the ground. */
export const CELL = 0.2;
export const COLUMN = 0.4;
/** The walker climbs four blocks, not more. Heights are blocks. */
const STEP = 4;
/** Chunks with a lower number belong to the map. The others are the things that move. */
export const FIRST_PART = 1024;
/** Things that move by themselves, in the order of `PARTS` in the build script. */
export const PARTS = ["body", "armL", "armR", "legL", "legR", "boat", "dancers", "gull", "drone", "cloud", "beam", "car", "balloon", "whale", "board", "coin", "rock", "gangway"] as const;
export type PartId = (typeof PARTS)[number];
/** Meters: one tile of the sea, the open sea around the map, and the middle of everything. */
export const TILE = 0.8;
export const OPEN_SEA = 24;
export const MIDDLE = { x: 312, z: 220 };
/** Meters of open sea around the map where the boat can go. */
const OPEN_WATER = 110;
/** Meters of one square of the heights. */
const SQUARE = 0.8;
/** Color number of the sea on the small map. */
export const OPEN = 255;

export type Point = [x: number, z: number];
export type Spot = [x: number, y: number, z: number];
type Way = [x: number, z: number, wide: number, deep: number];
export type Cannon = { at: Point; to: Point };
/** Positions from `scripts/explore/plan.py`. Directions are angles, and 0 looks at the viewer. */
export type Plan = {
  places: Record<PlaceId, { stand: Point; look: Spot; far: number }>;
  track: { line: Point[]; lane: number; start: number; pads: number[] };
  race: Way;
  floor: { x: number; z: number; y: number; tile: number; wide: number; deep: number };
  mooring: Spot;
  parking: Spot;
  cannons: Cannon[];
  crater: Point;
  /** The flying island: middle, height of its ground, and radius. */
  sky: [x: number, z: number, y: number, wide: number, deep: number];
  /** The funnel in the sea below it: middle, radius and depth. */
  whirl: [x: number, z: number, radius: number, deep: number];
  lantern: Spot;
  life: { boats: Way[]; drones: Spot[]; clouds: number[]; balloons: Spot[]; gulls: Spot[]; whales: Point[] };
  coins: Spot[];
};
/** Faces that the page draws together. `spots` holds the place and the side of a face, `looks` its color, light, lamp light and kind. */
type Chunk = { id: number; spots: Uint32Array<ArrayBuffer>; looks: Uint8Array<ArrayBuffer> };
/** For each tile of the sea: meters to the shore (in tenths), light, lamp light, and nothing. */
type Sea = { wide: number; deep: number; tiles: Uint8Array<ArrayBuffer> };
export type World = {
  wide: number; deep: number; colors: Uint8Array; plan: Plan; sea: Sea; chunks: Chunk[];
  /** Height to walk on plus one, or 0. */
  walk: Uint8Array;
  /** 1 where the boat has space. */
  sail: Uint8Array;
  /** The top of everything, for the camera. */
  tops: Uint8Array;
  /** The color of each square of the small map. */
  chart: { wide: number; deep: number; colors: Uint8Array };
};

export function readWorld(file: ArrayBuffer): World {
  const head = 32;
  const [wide, deep, paints, parts, faces, seaWide, seaDeep, letters] = new Uint32Array(file, 0, head / 4);
  const table = new Uint32Array(file, head, parts * 3);
  let at = head + parts * 12;
  const take = (size: number) => new Uint8Array(file, (at += size) - size, size);
  const colors = take(paints * 3);
  const plan: Plan = JSON.parse(new TextDecoder().decode(take(letters)));
  const walk = take(wide * deep);
  const sail = take(wide * deep);
  const tops = take((wide * deep) / 4);
  const chart = { wide: wide / 4, deep: deep / 4, colors: take((wide * deep) / 16) };
  const tiles = new Uint8Array(seaWide * seaDeep * 4);

  for (let n = 0; n < 3; n++) {
    take(seaWide * seaDeep).forEach((value, i) => {
      tiles[i * 4 + n] = value;
    });
  }

  const steps = [take(faces), take(faces), take(faces), take(faces)];
  const looks = [take(faces), take(faces), take(faces), take(faces)];
  const allSpots = new Uint32Array(faces);
  const allLooks = new Uint8Array(faces * 4);

  // The file holds the step from one face to the next, byte by byte, because that packs well.
  for (let i = 0, spot = 0; i < faces; i++) {
    spot += steps[0][i] | (steps[1][i] << 8) | (steps[2][i] << 16) | (steps[3][i] << 24);
    allSpots[i] = spot;

    for (let n = 0; n < 4; n++) {
      allLooks[i * 4 + n] = looks[n][i];
    }
  }

  const chunks = Array.from({ length: parts }, (_, i) => {
    const [id, start, count] = table.subarray(i * 3, i * 3 + 3);

    return { id, spots: allSpots.slice(start, start + count), looks: allLooks.slice(start * 4, (start + count) * 4) };
  });

  return { wide, deep, colors, plan, walk, sail, tops, chart, sea: { wide: seaWide, deep: seaDeep, tiles }, chunks };
}

const columnOf = (meters: number) => Math.floor(meters / COLUMN);
const middleOf = (column: number) => (column + 0.5) * COLUMN;

/** Height of the ground in blocks, or -1 where nobody can walk. The point is in meters. */
export function heightAt({ wide, deep, walk }: World, x: number, z: number): number {
  const [i, k] = [columnOf(x), columnOf(z)];

  return i < 0 || k < 0 || i >= wide || k >= deep ? -1 : walk[k * wide + i] - 1;
}

export function canStep(world: World, from: Point, to: Point): boolean {
  const next = heightAt(world, ...to);

  return next >= 0 && Math.abs(next - heightAt(world, ...from)) <= STEP;
}

/** True where the boat has space. Around the map the sea is open, up to an edge that nobody sees. */
export function canSail({ wide, deep, sail }: World, x: number, z: number): boolean {
  const [i, k] = [columnOf(x), columnOf(z)];

  if (i < 0 || k < 0 || i >= wide || k >= deep) {
    return Math.max(-x, -z, x - wide * COLUMN, z - deep * COLUMN) < OPEN_WATER;
  }

  return sail[k * wide + i] === 1;
}

/** Meters to the top of what stands at a point. */
export function topAt({ wide, deep, tops }: World, x: number, z: number): number {
  const [i, k] = [Math.floor(x / SQUARE), Math.floor(z / SQUARE)];

  return i < 0 || k < 0 || i >= wide / 2 || k >= deep / 2 ? 0 : tops[(k * wide) / 2 + i] * CELL;
}

/** The free point nearest to a point, up to `reach` meters away. */
export function nearestFree(world: World, x: number, z: number, reach = 6): Point | null {
  let best: Point | null = null;
  let least = reach;

  for (let k = columnOf(z - reach); k <= columnOf(z + reach); k++) {
    for (let i = columnOf(x - reach); i <= columnOf(x + reach); i++) {
      const spot: Point = [middleOf(i), middleOf(k)];
      const far = Math.hypot(spot[0] - x, spot[1] - z);

      if (far < least && heightAt(world, ...spot) >= 0) {
        [least, best] = [far, spot];
      }
    }
  }

  return best;
}

const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Two columns to each side. */
const SIDES: Point[] = [[COLUMN * 2, 0], [-COLUMN * 2, 0], [0, COLUMN * 2], [0, -COLUMN * 2]];

/** The shortest way between two points, without the first one. Empty when there is none. */
export function findWay(world: World, from: Point, to: Point): Point[] {
  const { wide, deep } = world;
  const cost = new Float32Array(wide * deep).fill(Infinity);
  const before = new Int32Array(wide * deep).fill(-1);
  const [start, goal] = [from, to].map(([x, z]) => columnOf(z) * wide + columnOf(x));
  const pointOf = (at: number): Point => [middleOf(at % wide), middleOf(Math.floor(at / wide))];
  /** Columns to visit, in rings of the same cost. */
  const rings: number[][] = [[start]];

  /** A way in the middle of a road is nicer than one along the wall. */
  const besideWall = ([x, z]: Point) => SIDES.some(([a, b]) => heightAt(world, x + a, z + b) < 0);

  cost[start] = 0;

  for (let ring = 0; ring < rings.length && cost[goal] === Infinity; ring++) {
    for (const now of rings[ring] ?? []) {
      if (Math.round(cost[now] * 2) !== ring) {
        continue;
      }

      const [x, z] = pointOf(now);

      for (const [dx, dz] of AROUND) {
        const step: Point = [x + dx * COLUMN, z + dz * COLUMN];

        // No short cut across a corner.
        if (!canStep(world, [x, z], step) || (dx && dz && !(canStep(world, [x, z], [step[0], z]) && canStep(world, [x, z], [x, step[1]])))) {
          continue;
        }

        const next = now + dz * wide + dx;
        const total = cost[now] + (dx && dz ? 1.5 : 1) + (besideWall(step) ? 0.5 : 0);

        if (total < cost[next]) {
          cost[next] = total;
          before[next] = now;
          (rings[Math.round(total * 2)] ??= []).push(next);
        }
      }
    }
  }

  const way: Point[] = [];

  for (let now = goal; now !== start; now = before[now]) {
    if (now < 0) {
      return [];
    }

    way.unshift(pointOf(now));
  }

  return way;
}
