import type { Puffs } from "@/lib/explore/puffs";
import { newLook, type Scene } from "@/lib/explore/scene";
import { directionAt, type Track, trackAt } from "@/lib/explore/track";
import { canSail, CELL, heightAt, nearestFree, type Point, type World } from "@/lib/explore/world";

/** How the boat and the car move. Speeds are meters in one second. `grip` is how fast they stop sliding, `probes` the points that must stay free (side, ahead). */
const KINDS = {
  boat: { push: 9, brake: 9, most: 17, boost: 25, back: 6, steer: 1.5, grip: 1.6, probes: [[0, 3.8], [-1.3, 2.4], [1.3, 2.4], [-1.3, -3.4], [1.3, -3.4]] },
  car: { push: 15, brake: 30, most: 26, boost: 33, back: 8, steer: 3, grip: 7, probes: [[0, 2.5], [-1, 2.2], [1, 2.2], [-1, -2.2], [1, -2.2]] },
} as const;
const CAR_CELL = CELL * 0.8;
/** Blocks that a wheel climbs. */
const CLIMB = 6;
/** Beside the road the car is slow. */
const SAND = 0.5;
/** Meters where the boat can find the beach, and the car the water. */
const SHORE = 15;
/** Seconds of the change from boat to car. */
const CHANGE = 0.9;
/** Meters between the visitor's boat and another one. */
const BUMP = 6;
/** With this many seconds of trying inside this many meters, it is stuck. */
const STUCK = { seconds: 3, meters: 2.5 };
const PUSHED = { speed: 40, seconds: 0.9 };
const FOAM = ["#ffffff", "#c3f3fa", "#7fe3f2"];
const SPARKS = ["#ffc21a", "#ff6b3d", "#ffffff"];
const DUST = ["#ffcb7a", "#ffdf94"];
const CUBES = ["#7ff6ff", "#ffffff", "#f0383e"];

type Kind = keyof typeof KINDS;
type Drive = { throttle: number; steer: number; boost: boolean };
type VehicleOptions = { world: World; scene: Scene; puffs: Puffs; track: Track; others: { x: number; z: number }[]; still: boolean; onHit: (force: number) => void };
export type Vehicle = ReturnType<typeof createVehicle>;

/** One thing with two shapes: a boat on the sea, and a Tesla on the race island. It changes on the beach. */
export function createVehicle({ world, scene, puffs, track, others, still, onHit }: VehicleOptions) {
  const { race, mooring, parking, track: { lane, pads } } = world.plan;
  const looks = { boat: newLook(), car: newLook() };
  const set = { boat: scene.flock("boat", 1, looks.boat), car: scene.flock("car", 1, looks.car) };
  const at = { x: 0, y: 0, z: 0 };
  let kind: Kind = "boat";
  let angle = 0;
  let speed = 0;
  /** Where it really moves: a fast car slides. */
  let slide = { x: 0, z: 0 };
  let lean = 0;
  let pushed = 0;
  /** The change: seconds since it began, and both ends. */
  let change: { seconds: number; from: Point; to: Point } | null = null;
  let foam = 0;
  /** Where it was the last time that it really moved. */
  let anchor = { x: 0, z: 0, seconds: 0 };

  const ahead = (far: number, side = 0, x = at.x, z = at.z): Point => [x + Math.sin(angle) * far + Math.cos(angle) * side, z + Math.cos(angle) * far - Math.sin(angle) * side];
  const onRaceIsland = ([x, z]: Point) => Math.hypot((x - race[0]) / race[2], (z - race[1]) / race[3]) < 1.12;

  /** True when this shape has space at a point. */
  function fits(shape: Kind, x: number, z: number) {
    const middle = heightAt(world, x, z);

    return KINDS[shape].probes.every(([side, far]) => {
      const point = ahead(far, side, x, z);

      if (shape === "boat") {
        return canSail(world, ...point);
      }

      const height = heightAt(world, ...point);

      return middle >= 0 && height >= 0 && Math.abs(height - middle) <= CLIMB;
    });
  }

  function put(shape: Kind, x: number, z: number, side: number) {
    kind = shape;
    angle = side;
    speed = lean = pushed = 0;
    slide = { x: 0, z: 0 };
    change = null;
    anchor = { x, z, seconds: 0 };
    Object.assign(at, { x, y: shape === "car" ? heightAt(world, x, z) * CELL : 0, z });
    looks.boat.uGone.value = Number(shape === "car");
    looks.car.uGone.value = Number(shape === "boat");
  }

  /** On the beach the boat becomes a car, and at the water the car becomes a boat. */
  function tryChange() {
    const next: Kind = kind === "boat" ? "car" : "boat";

    if (next === "boat" && (heightAt(world, ...ahead(3.4)) >= 0 || !canSail(world, ...ahead(6)))) {
      return false;
    }

    for (let far = 3; far <= SHORE; far += 0.5) {
      const to = ahead(far);

      if ((next === "boat" || onRaceIsland(to)) && fits(next, ...to)) {
        change = { seconds: still ? CHANGE : 0, from: [at.x, at.z], to };
        puffs.burst({ x: to[0], y: 1.5, z: to[1], colors: CUBES, count: 40, speed: 7, up: 9, size: 0.45, seconds: 1.1 });

        return true;
      }
    }

    return false;
  }

  function moveChange(seconds: number) {
    if (!change) {
      return;
    }

    change.seconds += seconds;
    const part = Math.min(1, change.seconds / CHANGE);
    const { from, to } = change;
    const next: Kind = kind === "boat" ? "car" : "boat";

    looks[kind].uGone.value = Math.min(1, part * 1.5);
    looks[next].uGone.value = Math.max(0, 1 - Math.max(0, part - 0.33) * 1.5);
    Object.assign(at, { x: from[0] + (to[0] - from[0]) * part, z: from[1] + (to[1] - from[1]) * part });

    if (part >= 1) {
      const keep = angle;

      put(next, ...to, keep);
      speed = 9;
    }
  }

  function drive(seconds: number, { throttle, steer, boost }: Drive) {
    const { push, brake, most, boost: fastest, back, steer: turns, grip } = KINDS[kind];
    const place = kind === "car" ? trackAt(track, at.x, at.z) : null;
    const off = place && place.far > lane + 0.8;

    pushed = Math.max(0, pushed - seconds);

    if (place && !off && pads.some((pad) => Math.abs(place.index - pad) < 2)) {
      pushed = PUSHED.seconds;
    }

    const limit = pushed ? PUSHED.speed : (boost ? fastest : most) * (off ? SAND : 1);
    const wanted = throttle > 0 ? throttle * limit : throttle * back;
    const force = pushed ? 60 : throttle * speed < 0 ? brake : Math.abs(speed) > Math.abs(wanted) ? push * (throttle ? 1.6 : 0.6) : push;

    speed += Math.max(-force * seconds, Math.min(force * seconds, (pushed ? limit : wanted) - speed));
    // It turns only while it moves, and less when it is very fast.
    const before = angle;

    angle -= steer * turns * seconds * Math.min(1, Math.abs(speed) / 7) * Math.sign(speed) * (1 - Math.min(0.45, Math.abs(speed) / 80));

    if (!fits(kind, at.x, at.z)) {
      angle = before;
    }

    lean += (steer * Math.min(1, speed / 20) - lean) * Math.min(1, seconds * 6);
    const hold = 1 - Math.exp(-grip * seconds);

    slide.x += (Math.sin(angle) * speed - slide.x) * hold;
    slide.z += (Math.cos(angle) * speed - slide.z) * hold;
    const [x, z] = [at.x + slide.x * seconds, at.z + slide.z * seconds];
    const other = kind === "boat" && others.find((boat) => Math.hypot(boat.x - x, boat.z - z) < BUMP && Math.hypot(boat.x - x, boat.z - z) < Math.hypot(boat.x - at.x, boat.z - at.z));

    if (!other && fits(kind, x, z)) {
      Object.assign(at, { x, z });
    } else if (other || !(speed > 1 && tryChange())) {
      hit(x, z);
    }
  }

  /** Slides along a wall, or jumps back from it. */
  function hit(x: number, z: number) {
    const force = Math.hypot(slide.x, slide.z);

    if (force > 6) {
      puffs.burst({ x: ahead(3)[0], y: at.y + 1, z: ahead(3)[1], colors: kind === "boat" ? FOAM : SPARKS, count: 14, speed: 6, up: 6, size: 0.25 });
      onHit(Math.min(1.4, force / 18));
    }

    if (fits(kind, x, at.z)) {
      at.x = x;
      slide.z *= -0.3;
      speed *= 0.9;
    } else if (fits(kind, at.x, z)) {
      at.z = z;
      slide.x *= -0.3;
      speed *= 0.9;
    } else {
      speed *= -0.35;
      slide = { x: slide.x * -0.35, z: slide.z * -0.35 };
    }
  }

  function park(shape: Kind) {
    const [x, z, side] = shape === "boat" ? mooring : parking;

    put(shape, x, z, side);
  }

  /** A car that is stuck goes back to the track, and a boat to the pier. */
  function rescue(seconds: number, tries: boolean) {
    if (Math.hypot(at.x - anchor.x, at.z - anchor.z) > STUCK.meters || !tries) {
      anchor = { x: at.x, z: at.z, seconds: 0 };
    } else if ((anchor.seconds += seconds) > STUCK.seconds) {
      puffs.burst({ x: at.x, y: at.y + 1, z: at.z, colors: CUBES, count: 40, speed: 7, up: 9, size: 0.45, seconds: 1.1 });

      if (kind === "boat") {
        park("boat");
      } else {
        const { index } = trackAt(track, at.x, at.z);

        put("car", ...track.line[index], directionAt(track, index));
      }
    }
  }

  function trail(seconds: number) {
    const fast = Math.abs(speed);

    foam += seconds * fast;

    if (foam < 1.6 || fast < 5) {
      return;
    }

    foam = 0;
    const slides = Math.hypot(slide.x - Math.sin(angle) * speed, slide.z - Math.cos(angle) * speed) > 5;

    for (const side of [-1, 1]) {
      const [x, z] = ahead(-2.2, side * 0.9);

      if (kind === "boat") {
        puffs.burst({ x, y: 0.1, z, colors: FOAM, count: 1, speed: 1.4, up: 1.4, size: 0.45, seconds: 1.2, falls: false });
      } else if (pushed || slides) {
        puffs.burst({ x, y: at.y + 0.2, z, colors: pushed ? CUBES : DUST, count: 1, speed: 1, up: 1.6, size: 0.35, seconds: 0.8, falls: false });
      }
    }
  }

  function draw(time: number) {
    const [front, end] = [heightAt(world, ...ahead(1.8)), heightAt(world, ...ahead(-1.8))];

    if (kind === "car" && !change) {
      const ground = heightAt(world, at.x, at.z) * CELL;

      at.y += (Math.max(ground, at.y - 0.12) - at.y) * 0.4;
    }

    const wave = still ? 0 : Math.sin(time * 1.6) * 0.07;
    const nose = kind === "boat" ? -Math.max(0, speed) * 0.006 : front >= 0 && end >= 0 ? Math.atan2((end - front) * CELL, 3.6) : 0;

    set.boat({ x: at.x, y: wave, z: at.z, turn: angle, lean: kind === "boat" ? nose : 0, roll: lean * 0.16 + wave * 0.5, cell: looks.boat.uGone.value < 1 ? CELL : 0 });
    set.car({ x: at.x, y: Math.max(at.y, 0.2), z: at.z, turn: angle, lean: kind === "car" ? nose : 0, roll: lean * -0.07, cell: looks.car.uGone.value < 1 ? CAR_CELL : 0 });
  }

  return {
    at, looks,
    get kind() {
      return kind;
    },
    get angle() {
      return angle;
    },
    get speed() {
      return speed;
    },
    get changes() {
      return change !== null;
    },
    /** Goes back to the pier, or to the garage of the race island. */
    park,
    /** Waits at a point: the start of a race. */
    hold(x: number, z: number, side: number) {
      Object.assign(at, { x: at.x + (x - at.x) * 0.12, z: at.z + (z - at.z) * 0.12 });
      angle += Math.atan2(Math.sin(side - angle), Math.cos(side - angle)) * 0.15;
      speed = 0;
      slide = { x: 0, z: 0 };
    },
    /** Where a walker can stand beside it, or null. */
    exit: (): Point | null => (change ? null : nearestFree(world, ...ahead(0, 2.6), kind === "boat" ? 7 : 4)),
    /** Moves for one frame. Without a driver it stops. */
    update(seconds: number, time: number, order: Drive | null) {
      if (change) {
        moveChange(seconds);
      } else if (order || Math.abs(speed) > 0.1) {
        drive(seconds, order ?? { throttle: 0, steer: 0, boost: false });
        trail(seconds);
        rescue(seconds, order !== null && order.throttle !== 0);
      }

      draw(time);
    },
  };
}
