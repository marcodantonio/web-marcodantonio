import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { findBerth } from "../lib/explore/dock.ts";
import { NAME, readScore, timeOf } from "../lib/explore/scores.ts";
import { calmWater, waterAt } from "../lib/explore/whirl.ts";
import { createLaps, trackAt } from "../lib/explore/track.ts";
import { canSail, findWay, FIRST_PART, heightAt, nearestFree, PARTS, PLACES, readWorld } from "../lib/explore/world.ts";

const file = readFileSync(new URL("../public/explore/world.bin", import.meta.url));
const world = readWorld(new Uint8Array(gunzipSync(file)).buffer);
const { places, cannons, mooring, track, coins, race } = world.plan;

const standOf = (id) => nearestFree(world, ...places[id].stand);
const joined = (from, to) => findWay(world, from, to).length > 0 && findWay(world, to, from).length > 0;

test("the map file is complete and stays small", () => {
  const colors = world.colors.length / 3;

  assert.ok(world.chunks.every(({ spots, looks }) => looks.length === spots.length * 4 && looks.every((value, i) => i % 4 || value < colors)));
  assert.deepEqual(world.chunks.map(({ id }) => id - FIRST_PART).filter((part) => part >= 0), [...PARTS.keys()]);
  assert.ok(file.length < 5_500_000, `${file.length} bytes`);
});

test("bridges join every place, but not the flying island and the race island", () => {
  const apart = PLACES.filter((id) => id !== "welcome" && !joined(standOf("welcome"), standOf(id)));

  assert.deepEqual(apart, ["projects", "tesla"]);
});

test("each cannon stands on a way and shoots to free ground on the other side", () => {
  const [up, down] = cannons;
  // Free ground beside the wheels
  const beside = ([x, z]) => [[3, 0], [-3, 0], [0, 3], [0, -3]].map(([a, b]) => nearestFree(world, x + a, z + b)).filter(Boolean);

  assert.ok(beside(up.at).some((at) => joined(standOf("welcome"), at)));
  assert.ok(beside(down.at).some((at) => joined(standOf("projects"), at)));
  assert.ok(joined(standOf("projects"), nearestFree(world, ...up.to)));
  assert.ok(joined(standOf("welcome"), nearestFree(world, ...down.to)));
});

test("the boat finds a place beside each island, and the gangway reaches the land", () => {
  const PROBES = [[0, 3.8], [-1.3, 2.4], [1.3, 2.4], [-1.3, -3.4], [1.3, -3.4]];
  const fits = (x, z, turn) => PROBES.every(([side, far]) => canSail(world, x + Math.sin(turn) * far + Math.cos(turn) * side, z + Math.cos(turn) * far - Math.sin(turn) * side));

  for (const id of PLACES.filter((name) => !["projects", "tesla"].includes(name))) {
    const [standX, standZ] = places[id].stand;
    // From each side the boat comes from the sea to the shore.
    const berths = Array.from({ length: 12 }, (_, n) => (n / 12) * Math.PI * 2).map((side) => {
      for (let far = 90; far > 5; far -= 1) {
        const [x, z] = [standX + Math.sin(side) * far, standZ + Math.cos(side) * far];

        if (canSail(world, x, z) && !canSail(world, x - Math.sin(side) * 6, z - Math.cos(side) * 6)) {
          const berth = findBerth(world, [x, z], side + Math.PI, fits);

          if (berth) {
            return berth;
          }
        }
      }

      return null;
    }).filter(Boolean);

    assert.ok(berths.length >= 4, `${id}: ${berths.length}`);
    assert.ok(berths.every(({ at, angle, edge, land }) => fits(...at, angle) && heightAt(world, ...land) >= 0 && Math.hypot(edge[0] - land[0], edge[1] - land[1]) < 5.5));
  }

  assert.equal(findBerth(world, [-50, 200], 0, fits), null);
});

test("the funnel is in open sea, and the wind can throw a boat to calm water from each side", () => {
  const [x, z, radius, deep] = world.plan.whirl;

  assert.equal(waterAt(world, radius), 0);
  assert.ok(Math.abs(waterAt(world, 0) + deep) < 0.01);

  for (let a = -radius; a <= radius; a++) {
    for (let b = -radius; b <= radius; b++) {
      if (Math.hypot(a, b) < radius) {
        assert.ok(canSail(world, x + a, z + b), `${a} ${b}`);
      }
    }
  }

  for (let side = 0; side < 6; side++) {
    const calm = calmWater(world, side, (...at) => canSail(world, at[0], at[1]));

    assert.ok(calm && Math.hypot(calm.at[0] - x, calm.at[1] - z) > radius * 1.5);
  }
});

test("the boat can sail from the pier to the beach of the race island", () => {
  const STEP = 2;
  const free = (x, z) => [[0, 0], [2, 2], [2, -2], [-2, 2], [-2, -2]].every(([a, b]) => canSail(world, x + a, z + b));
  const start = [mooring[0] + 4, mooring[1] + 8];
  const seen = new Set([String(start)]);
  const open = [start];
  let near = Infinity;

  for (const [x, z] of open) {
    near = Math.min(near, Math.hypot((x - race[0]) / race[2], (z - race[1]) / race[3]));

    for (const next of [[x + STEP, z], [x - STEP, z], [x, z + STEP], [x, z - STEP]]) {
      if (!seen.has(String(next)) && free(...next)) {
        seen.add(String(next));
        open.push(next);
      }
    }
  }

  assert.ok(near < 1.15, `${near}`);
});

test("nothing stands on the race track, and its hills are soft", () => {
  const { line, lane } = track;

  line.forEach(([x, z], i) => {
    const [a, b] = line[(i + 1) % line.length];
    const far = Math.hypot(a - x, b - z);

    assert.ok(Math.abs(heightAt(world, a, b) - heightAt(world, x, z)) <= 2, `step at ${i}`);

    for (let side = 1 - lane; side < lane; side += 0.5) {
      assert.ok(heightAt(world, x - ((b - z) / far) * side, z + ((a - x) / far) * side) > 0, `something at ${i}, ${side}`);
    }
  });
});

test("the sea is open around the map, up to an edge", () => {
  assert.ok([[-60, 200], [680, 200], [300, -60], [300, 500]].every(([x, z]) => canSail(world, x, z)));
  assert.ok(!canSail(world, -200, 200));
});

test("every golden block has free ground", () => {
  assert.equal(coins.length, 50);
  assert.ok(coins.every(([x, , z]) => heightAt(world, x, z) >= 0));
});

test("a tap on the sea finds the shore only when it is near", () => {
  assert.deepEqual(nearestFree(world, ...standOf("welcome")), standOf("welcome"));
  assert.equal(nearestFree(world, 0, 0), null);
  assert.equal(heightAt(world, -1, 5), -1);
});

test("a lap needs the whole track in order", () => {
  const whole = createLaps(track, 1);
  const cheat = createLaps(track, 1);
  const at = (step) => (track.start + step) % track.line.length;

  for (let step = 0; step <= track.line.length; step++) {
    whole.pass(at(step));
  }

  // To and fro over the start line, and a jump over the middle
  for (const step of [0, 5, track.line.length - 5, 0, 5, 90, 5, 0]) {
    cheat.pass(at(step));
  }

  assert.equal(whole.done, true);
  assert.equal(cheat.done, false);
  assert.equal(trackAt(track, ...track.line[7]).index, 7);
});

test("the server takes only possible scores with three letters", () => {
  const read = (body) => readScore(JSON.stringify(body));

  assert.deepEqual(read({ game: "race", name: "MDA", value: 45_000, more: 1 }), { game: "race", name: "MDA", value: 45_000 });
  assert.deepEqual(read({ game: "dance", name: "AB1", value: 7 }), { game: "dance", name: "AB1", value: 7 });

  for (const wrong of [null, { game: "chess", name: "MDA", value: 5 }, { game: "toString", name: "MDA", value: 5 }, { game: "race", name: "MDA", value: 100 }, { game: "dance", name: "MDA", value: 1.5 }, { game: "dance", name: "mda", value: 5 }, { game: "dance", name: "MARCO", value: 5 }, { game: "dance", name: "KKK", value: 5 }, { game: "dance", name: ["MDA"], value: 5 }]) {
    assert.equal(read(wrong), null, JSON.stringify(wrong));
  }

  assert.equal(readScore("{"), null);
  assert.ok(!NAME.test("AB\n"));
  assert.equal(timeOf(83_456), "1:23.45");
});
