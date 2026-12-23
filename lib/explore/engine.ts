import { createCoins } from "@/lib/explore/coins";
import { createDance, type DanceHud } from "@/lib/explore/dance";
import { createFlight } from "@/lib/explore/flight";
import { createInput } from "@/lib/explore/input";
import { createLife } from "@/lib/explore/life";
import { createPuffs } from "@/lib/explore/puffs";
import { createRace, type RaceHud } from "@/lib/explore/race";
import { createScene } from "@/lib/explore/scene";
import type { Game } from "@/lib/explore/scores";
import { createVehicle } from "@/lib/explore/vehicle";
import { createView } from "@/lib/explore/view";
import { createWalker } from "@/lib/explore/walker";
import { CELL, COLUMN, heightAt, PLACES, type PlaceId, type Point, readWorld, type Spot, type World } from "@/lib/explore/world";
import { has3d } from "@/lib/stage/device";

const FILE = "/explore/world.bin";
/** Meters. A place counts as reached inside this circle. */
const REACH = 7;
/** Meters to the boat or the car where the visitor can get in. */
const BOARD = 6.5;
/** Seconds: the camera above the map before it falls to the pier, and each half of a quick trip. */
const [HELLO, FADE] = [0.25, 0.75];
/** Seconds from the boat to the land, and the height of its deck in meters. */
const [CROSS, DECK] = [0.9, 0.5];
/** The camera flies this long between both halves. */
const PASSAGE = 0.8;
const CUBES = ["#7ff6ff", "#ffffff", "#9db4ff"];
const PARTY = ["#ffc21a", "#ff3f7f", "#7ff6ff", "#7a3ff2"];

export type Action = "boat" | "car" | "dock" | "leave" | "fire" | "dance";
/** A place on the small map in percent. Outside, the arrow waits at the edge. */
const inMap = (part: number) => Math.min(1, Math.max(0, part)) * 100;

/** What the page shows above the drawing. */
export type Hud = { action: Action | null; ride: "foot" | "boat" | "car" | "air"; /** False until the visitor does something. */ moved: boolean; coins: number; whole: number; game: RaceHud | DanceHud | null };
type Options = {
  canvas: HTMLCanvasElement;
  /** One element for each place. The engine keeps it above its place. */
  labels: HTMLElement[];
  stick: HTMLElement;
  /** The small map, and the arrow on it. */
  chart: HTMLCanvasElement;
  arrow: HTMLElement;
  still: boolean;
  /** From 0 to 1. */
  onLoad: (part: number) => void;
  /** Ends when the page has time for heavy work. */
  quiet: () => Promise<void>;
  onPlace: (place: PlaceId | null) => void;
  onOverview: (on: boolean) => void;
  onHud: (hud: Hud) => void;
  onEnd: (game: Game, value: number) => void;
};
export type Explorer = Awaited<ReturnType<typeof createExplorer>>;

/** Loads the map and tells how much of it is here. */
async function loadWorld({ onLoad, quiet }: Pick<Options, "onLoad" | "quiet">) {
  const answer = await fetch(FILE);

  if (!answer.ok) {
    throw new Error(`The map did not load: ${answer.status}`);
  }

  const whole = Number(answer.headers.get("content-length"));
  let here = 0;
  const counter = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(piece, stream) {
      here += piece.length;
      onLoad(whole ? Math.min(1, here / whole) : 0.5);
      stream.enqueue(piece);
    },
  });

  const file = await new Response(answer.body!.pipeThrough(counter).pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();

  await quiet();

  return readWorld(file);
}

/** Paints the small map. The sea stays open. */
function drawChart(canvas: HTMLCanvasElement, { chart: { wide, deep, colors: squares }, colors }: World) {
  const context = canvas.getContext("2d")!;

  Object.assign(canvas, { width: wide, height: deep });
  const picture = context.createImageData(wide, deep);

  squares.forEach((paint, i) => {
    if (paint < colors.length / 3) {
      picture.data.set([...colors.subarray(paint * 3, paint * 3 + 3), 255], i * 4);
    }
  });
  context.putImageData(picture, 0, 0);
}

/** Loads the map, connects the parts of the game, and draws them in each frame. */
export async function createExplorer({ canvas, labels, stick, chart, arrow, still, onLoad, quiet, onPlace, onOverview, onHud, onEnd }: Options) {
  if (!has3d()) {
    throw new Error("This browser cannot draw in 3D");
  }

  const world = await loadWorld({ onLoad, quiet });
  const { plan } = world;
  const track = { line: plan.track.line, start: plan.track.start };
  const scene = createScene(canvas, world);

  scene.resize();
  drawChart(chart, world);
  const life = createLife(world, scene, track);
  const puffs = createPuffs(scene, still);
  const walker = createWalker({ world, scene, puffs, still });
  const view = createView({ world, scene, labels, still, onOverview });
  const vehicle = createVehicle({ world, scene, puffs, track, others: life.fleet, still, onHit: view.hit });
  const flight = createFlight({ world, walker, puffs, still, onShot: view.hit });
  const race = createRace({ world, track, scene, puffs, vehicle, onEnd: (ms) => onEnd("race", ms) });
  const dance = createDance({ world, scene, puffs, onEnd: (rounds) => onEnd("dance", rounds) });
  const coins = createCoins(world, scene, puffs);
  /** True while the visitor sits in the boat or in the car. */
  let rides = false;
  /** The way between the boat and the land. */
  let crossing: { seconds: number; from: Spot; to: Spot; aboard: boolean } | null = null;
  /** A quick trip: the blocks fly away here and come together there. */
  let trip: { to: PlaceId; seconds: number; left: boolean } | null = null;
  /** Number of the place where the walker is, or -1. */
  let here = -1;
  let night = 0;
  let last = performance.now();
  let frame = 0;
  let greeting = still ? 0 : HELLO;
  let told = "";
  let moved = false;
  let gone = false;
  /** The whole map in meters. */
  const [width, depth] = [world.wide * COLUMN, world.deep * COLUMN];

  vehicle.park("boat");

  if (coins.found === coins.whole) {
    walker.look.uGold.value = 1;
  }

  const input = createInput({
    canvas, stick,
    onTap(left, top) {
      const to = free() && !rides ? view.pick(left, top) : null;

      if (to) {
        moved = true;
        walker.walkTo(to);
        view.setOverview(false);
      }
    },
    onTurn: view.turnBy,
    onZoom: view.zoom,
    onKey(code) {
      if (code === "KeyM") {
        view.setOverview(!view.overview);
      } else if (code === "Space") {
        if (free() && !rides) {
          walker.jump();
        }
      } else if (code.startsWith("Digit")) {
        go(PLACES[Number(code.slice(5)) - 1]);
      } else {
        act();
      }
    },
  });

  /** True when the visitor can decide what comes next. */
  function free() {
    return !gone && !trip && !crossing && !flight.on && !vehicle.busy;
  }

  /** What the key E does here. */
  function actionHere(): Action | null {
    const { x, z } = walker.at;

    if (!free() || dance.on) {
      return null;
    }

    if (rides) {
      if (vehicle.kind === "boat") {
        return vehicle.canDock() ? "dock" : null;
      }

      return Math.abs(vehicle.speed) < 7 && !race.holds && vehicle.exit() ? "leave" : null;
    }

    if (flight.near(x, z)) {
      return "fire";
    }

    if (dance.has(x, z)) {
      return "dance";
    }

    return Math.hypot(vehicle.at.x - x, vehicle.at.z - z) < BOARD ? vehicle.kind : null;
  }

  function act() {
    const action = actionHere();

    if (!action) {
      return;
    }

    view.setOverview(false);

    if (action === "fire") {
      flight.fire(flight.near(walker.at.x, walker.at.z)!);
    } else if (action === "dance") {
      dance.start();
      view.aim(30, 0);
    } else if (action === "dock") {
      vehicle.dock();
    } else if (action === "boat") {
      const { x, y, z } = walker.at;

      crossing = { seconds: 0, from: [x, y, z], to: [vehicle.at.x, DECK, vehicle.at.z], aboard: true };
    } else if (action === "leave") {
      const [x, z] = vehicle.exit()!;

      rides = false;
      race.stop();
      walker.put(x, z, vehicle.angle);
      view.aim();
    } else {
      rides = true;
      view.aim(19);
    }
  }

  /** From the boat to the land when it lies there. */
  function goAshore([x, z]: Point) {
    crossing = { seconds: 0, from: [vehicle.at.x, DECK, vehicle.at.z], to: [x, Math.max(0, heightAt(world, x, z)) * CELL, z], aboard: false };
    rides = false;
    view.aim();
  }

  function moveCrossing(seconds: number, time: number) {
    if (!crossing) {
      return;
    }

    crossing.seconds += still ? CROSS : seconds;
    const { from, to, aboard } = crossing;
    const part = Math.min(1, crossing.seconds / CROSS);
    const [x, y, z] = from.map((start, i) => start + (to[i] - start) * part);

    // He walks over the gangway, and ends with a small jump.
    walker.cross(seconds, time, [x, y + Math.sin(part * Math.PI) * 0.7, z]);

    if (part >= 1) {
      crossing = null;

      if (aboard) {
        rides = true;
        vehicle.cast();
        view.aim(26);
      } else {
        walker.put(to[0], to[2]);
      }
    }
  }

  function arrive() {
    const next = rides || crossing || flight.on || trip ? -1 : PLACES.findIndex((id) => Math.hypot(plan.places[id].stand[0] - walker.at.x, plan.places[id].stand[1] - walker.at.z) < REACH);

    if (next !== here) {
      here = next;
      onPlace(PLACES[next] ?? null);
    }
  }

  function go(to: PlaceId) {
    if (!free()) {
      return;
    }

    moved = true;
    greeting = 0;
    dance.stop();
    race.stop();

    if (rides) {
      rides = false;
      walker.carry(0, 0, vehicle.at.x, vehicle.at.y + 0.6, vehicle.at.z, vehicle.angle);
    }

    trip = { to, seconds: still ? FADE : 0, left: false };
    puffs.burst({ ...walker.at, colors: CUBES, count: 26, speed: 3, up: 11, size: 0.22, seconds: 1.2 });
    view.setOverview(false);
  }

  /** The walker is gone in the middle of the trip, so nobody sees the jump. */
  function moveTrip(seconds: number, time: number) {
    if (!trip) {
      return;
    }

    trip.seconds += seconds;
    const { to, seconds: now } = trip;
    const { uGone } = walker.look;

    if (now >= FADE && !trip.left) {
      const { stand, far } = plan.places[to];

      trip.left = true;
      walker.put(...stand, 0);
      vehicle.park(to === "tesla" ? "car" : "boat");
      view.aim(far, 0);
    }

    const back = now - FADE - PASSAGE;

    uGone.value = now < FADE ? now / FADE : Math.min(1, Math.max(0, 1 - back / FADE));

    if (trip.left) {
      walker.update(0, time, null, false, 0);
    }

    if (back >= FADE || (still && trip.left)) {
      uGone.value = 0;
      trip = null;
      puffs.burst({ ...walker.at, colors: CUBES, count: 18, speed: 5, up: 4, size: 0.2 });
    }
  }

  function moveVisitor(seconds: number, time: number) {
    const { move, runs } = input;
    const wants = !gone && (move.x !== 0 || move.z !== 0);

    if (wants) {
      moved = true;
      greeting = 0;
      view.setOverview(false);
    }

    if (trip) {
      moveTrip(seconds, time);
    } else if (crossing) {
      moveCrossing(seconds, time);
    } else if (flight.on) {
      if (flight.update(seconds, time)) {
        view.aim();
      }
    } else if (rides) {
      const { x, y, z } = vehicle.at;

      walker.carry(seconds, time, x, vehicle.kind === "boat" ? y + 0.5 : y, z, vehicle.angle);
    } else {
      walker.update(seconds, time, wants ? Math.atan2(move.x, move.z) + view.turn : null, runs, view.turn);
    }

    if (rides && vehicle.berth) {
      goAshore(vehicle.berth.land);
    }

    // The car has a roof, so its driver is not in the drawing.
    walker.look.uGone.value = trip ? walker.look.uGone.value : rides && (vehicle.kind === "car" || vehicle.changes) ? 1 : 0;
    scene.shade.visible = !rides && !trip && !crossing;
    vehicle.update(seconds, time, rides && !race.holds ? { throttle: -move.z, steer: move.x, boost: runs } : null);
    race.update(seconds, rides && vehicle.kind === "car");
    dance.update(seconds, time, walker.at.x, walker.at.z);

    if (coins.update(time, walker.at.x, walker.at.y, walker.at.z) && coins.found === coins.whole) {
      walker.look.uGold.value = 1;
      puffs.burst({ ...walker.at, colors: PARTY, count: 160, speed: 14, up: 18, size: 0.45, seconds: 2.4 });
    }

    arrive();
  }

  /** Tells the page only what changed. A clock changes ten times in one second. */
  function tell() {
    const game = race.hud ?? dance.hud;
    const hud: Hud = {
      action: actionHere(), ride: flight.on ? "air" : rides ? vehicle.kind : "foot", moved, coins: coins.found, whole: coins.whole,
      game: game?.kind === "race" ? { ...game, ms: Math.floor(game.ms / 100) * 100 } : game && { ...game, left: Math.round(game.left * 20) / 20 },
    };
    const text = JSON.stringify(hud);

    if (text !== told) {
      told = text;
      onHud(hud);
    }

    arrow.style.translate = `${inMap(walker.at.x / width)}cqw ${inMap(walker.at.z / depth)}cqh`;
    arrow.style.rotate = `${-(rides ? vehicle.angle : view.turn + Math.PI)}rad`;
  }

  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const elapsed = now - last;
    const seconds = Math.min(elapsed / 1000, 0.05);
    const time = still ? 20 : now / 1000;
    const { uTime, uNight } = scene.uniforms;

    last = now;
    uTime.value = time;
    uNight.value += (night - uNight.value) * (still ? 1 : Math.min(1, seconds * 4));

    if (greeting > 0 && (greeting -= seconds) <= 0) {
      view.setOverview(false);
    }

    life.update(time, !(rides && vehicle.kind === "car"));
    moveVisitor(seconds, time);
    puffs.update(seconds);
    view.update(seconds, {
      ...walker.at, chase: rides ? vehicle.angle : null, place: walker.onWay || input.move.x || input.move.z || dance.on ? -1 : here,
      stretch: rides ? Math.abs(vehicle.speed) / 70 : flight.on ? 0.7 : walker.ride * 0.45,
    }, input.spin);
    tell();
    scene.draw(elapsed);
  }

  const sizes = new ResizeObserver(scene.resize);

  life.update(0, true);
  await scene.warm();
  sizes.observe(canvas);

  return {
    /** Starts to draw. The camera falls from the clouds to the visitor at the pier. */
    start() {
      view.rise(true);
      last = performance.now();
      frame = requestAnimationFrame(draw);
      view.aim(plan.places.welcome.far, 0);

      if (still) {
        view.setOverview(false);
      }
    },
    go, act,
    /** The camera goes up to the clouds, and nobody can play any more. */
    leave() {
      gone = true;
      view.setOverview(true);
      view.rise(false);
    },
    setOverview: view.setOverview,
    setNight(on: boolean) {
      night = Number(on);
    },
    /** Moves the middle of the drawing out of the way of the text. */
    setShift: view.setShift,
    dispose() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      input.dispose();
      puffs.dispose();
      dance.dispose();
      life.dispose();
      scene.dispose();
    },
  };
}
