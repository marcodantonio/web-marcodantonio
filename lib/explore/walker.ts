import { newLook, type Scene } from "@/lib/explore/scene";
import { canStep, CELL, COLUMN, findWay, heightAt, nearestFree, type Point, type World } from "@/lib/explore/world";

/** Meters in one second: on a walk, on a run and on the board. */
const [PACE, RUN, FAST] = [9, 16, 24];
/** Seconds of running before the board comes. */
const WARM = 1.4;
/** The most seconds that a trip takes. */
const LONGEST = 7;
/** On a trip faster than this, the walker takes the board. */
const RIDE = 15;
/** Meters of one block of the walker. */
const BLOCK = 0.1;
/** Height of the hip, of the belly and of the shoulder in blocks. */
const [HIP, BELLY, SHOULDER] = [9, 11, 14];
const [LEAP, GRAVITY] = [8.5, 24];
/** One step of the way is short, so nobody runs through a wall. */
const STRIDE = 0.35;
/** At a wall he tries these turns, the small ones first. */
const SLIDES = [0, 0.5, -0.5, 1, -1, 1.4, -1.4];

export type Walker = ReturnType<typeof createWalker>;

/** The small Marco: he walks along a way or where the keys say, runs, jumps, and rides a board on a long trip. */
export function createWalker(world: World, scene: Scene, still: boolean) {
  const at = { x: 0, y: 0, z: 0 };
  const look = newLook();
  const [setBody, setArmL, setArmR, setLegL, setLegR] = (["body", "armL", "armR", "legL", "legR"] as const).map((part) => scene.flock(part, 1, look));
  const setBoard = scene.flock("board", 1, look);
  let way: Point[] = [];
  let pace = PACE;
  /** Where he should look, and where he looks now. */
  let turn = 0;
  let facing = 0;
  let stride = 0;
  /** From 0 to 1: how much he walks, and how much he rides. */
  let moving = 0;
  let ride = 0;
  /** Seconds that he runs. */
  let warm = 0;
  let hop = { up: 0, speed: 0 };

  const groundOf = (x: number, z: number) => Math.max(0, heightAt(world, x, z)) * CELL;

  /** One step to a point. False when something is in the way. */
  function step(x: number, z: number) {
    const free = canStep(world, [at.x, at.z], [x, z]);

    if (free) {
      Object.assign(at, { x, z });
    }

    return free;
  }

  /** Walks in a direction and slides along a wall. Returns the meters. */
  function push(angle: number, length: number) {
    let moved = 0;

    way = [];
    turn = angle;

    for (let left = length; left > 0; left -= STRIDE) {
      const part = Math.min(left, STRIDE);

      moved += SLIDES.some((side) => step(at.x + Math.sin(angle + side) * part * Math.cos(side), at.z + Math.cos(angle + side) * part * Math.cos(side))) ? part : 0;
    }

    return moved;
  }

  /** Walks along the way. Returns the meters. */
  function follow(length: number, home: number) {
    let left = length;

    while (way.length && left > 0) {
      const [x, z] = way[0];
      const far = Math.hypot(x - at.x, z - at.z);
      const part = Math.min(1, left / Math.max(far, 0.001));

      if (far > 0.01) {
        turn = Math.atan2(x - at.x, z - at.z);
      }

      at.x += (x - at.x) * part;
      at.z += (z - at.z) * part;
      left -= far * part;

      if (part >= 1) {
        way.shift();

        // At the end the walker looks at the visitor.
        if (!way.length) {
          turn = home;
        }
      }
    }

    return length - left;
  }

  /** Puts all his blocks in place. `tumble` turns him around his belly. */
  function pose(seconds: number, time: number, tumble = 0) {
    facing += Math.atan2(Math.sin(turn - facing), Math.cos(turn - facing)) * Math.min(1, seconds * 14);
    const walk = moving * (1 - ride);
    const air = Math.min(1, hop.up * 2);
    const swing = Math.sin(stride) * 0.8 * walk * (1 - air) + air * 0.6;
    const y = at.y + hop.up + Math.abs(Math.cos(stride)) * 0.1 * walk + ride * (0.75 + Math.sin(time * 5) * 0.06);

    // Legs and arms turn around the hip and the shoulder, not around the feet.
    const limb = (joint: number, lean: number) => {
      const [back, up] = [Math.sin(lean) * joint * BLOCK, (1 - Math.cos(lean)) * joint * BLOCK];

      return { x: at.x - Math.sin(facing) * back, y: y + up, z: at.z - Math.cos(facing) * back, turn: facing, lean, cell: BLOCK };
    };
    const whole = tumble ? limb(BELLY, tumble) : null;

    setBody(whole ?? { ...limb(0, 0), y: y + (still ? 0 : Math.sin(time * 2.2) * 0.02) });
    setLegL(whole ?? limb(HIP, swing));
    setLegR(whole ?? limb(HIP, -swing));
    setArmL(whole ?? limb(SHOULDER, -swing));
    setArmR(whole ?? limb(SHOULDER, swing));
    setBoard({ x: at.x, y: y - 0.12, z: at.z, turn: facing + (Math.PI / 2) * ride, roll: Math.sin(time * 3) * 0.05, cell: ride > 0.05 ? 0.12 : 0 });
    scene.shade.position.set(at.x, Math.max(groundOf(at.x, at.z), 0) + 0.04, at.z);
  }

  /** Stands at the free point nearest to a point. */
  function put(x: number, z: number, side = turn) {
    const [freeX, freeZ] = nearestFree(world, x, z, 12) ?? [x, z];

    way = [];
    Object.assign(at, { x: freeX, y: groundOf(freeX, freeZ), z: freeZ });
    turn = facing = side;
  }

  put(...world.plan.places.welcome.stand, 0);

  return {
    at, look, put,
    get ride() {
      return ride;
    },
    get onWay() {
      return way.length > 0;
    },
    /** Blocks above the ground. */
    get hops() {
      return hop.up > 0;
    },
    /** Starts a trip. Without motion, the trip ends at once. */
    walkTo(to: Point) {
      way = findWay(world, [at.x, at.z], to);
      pace = Math.max(PACE, (way.length * COLUMN * 1.15) / LONGEST);
      const end = way.at(-1);

      if (still && end) {
        put(...end);
      }
    },
    jump() {
      if (!hop.up) {
        hop = { up: 0.01, speed: LEAP };
      }
    },
    /** Moves for one frame. `angle` is the direction of the keys, `home` the side of the visitor. Returns the meters. */
    update(seconds: number, time: number, angle: number | null, runs: boolean, home: number) {
      warm = angle !== null && runs ? warm + seconds : 0;
      const moved = angle === null ? follow(pace * seconds, home) : push(angle, (warm > WARM ? FAST : runs ? RUN : PACE) * seconds);

      if (hop.up) {
        hop.speed -= GRAVITY * seconds;
        hop.up = Math.max(0, hop.up + hop.speed * seconds);
      }

      at.y += (groundOf(at.x, at.z) - at.y) * Math.min(1, seconds * 18);
      ride += (Number(warm > WARM || (way.length > 0 && pace > RIDE)) - ride) * Math.min(1, seconds * 6);
      moving += (Number(moved > 0) - moving) * Math.min(1, seconds * 12);
      stride += moved * 1.7;
      pose(seconds, time);

      return moved;
    },
    /** Flies or sits: somebody else moves him. */
    carry(seconds: number, time: number, x: number, y: number, z: number, side: number, tumble = 0) {
      Object.assign(at, { x, y, z });
      Object.assign(hop, { up: 0 });
      turn = facing = side;
      way = [];
      ride = moving = 0;
      pose(seconds, time, tumble);
    },
  };
}
