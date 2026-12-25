import { test } from 'vitest'
import assert from 'node:assert/strict'
import { AGENTS, createWorld, PRODUCTS, TOYS, worldShape, WORLDS } from '../src/features/stage/lib/worlds.ts'

/** Repeatable random numbers. */
const dice = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

test('every world fits the small and the large body', () => {
  for (const n of [48 * 48, 64 * 64])
    for (let world = 0; world < WORLDS; world++) {
      const { data, kinds, parts, spare } = worldShape(world, n, 10)
      assert.ok(data.length === n * 4 && data.every(Number.isFinite))
      assert.ok(kinds.every((kind) => kind >= 0 && kind < TOYS.length))
      assert.ok(parts.every((part) => part >= 0 && part < AGENTS))
      assert.ok(new Set(parts).size > 4, `world ${world} needs moving parts`)
      assert.ok(spare > 250, `world ${world} leaves ${spare} blocks for its base at ${n}`)
    }
})

test('every world moves, stays finite and is different at each visit', () => {
  for (let world = 0; world < WORLDS; world++) {
    const run = (seed) => {
      const live = createWorld(world, dice(seed))
      const taste = [1, 0.2, 0, 0, 0.6]
      const frames = []
      for (let i = 0; i < 60 * 90; i++) {
        live.update(1 / 60, taste)
        assert.ok(live.agents.every(Number.isFinite))
        if (i % 600 === 599) frames.push(live.agents.join())
      }
      return frames
    }
    const first = run(11)
    assert.equal(new Set(first).size, first.length, `world ${world} stands still`)
    assert.notEqual(first.at(-1), run(77).at(-1), `world ${world} repeats itself`)
  }
})

test('products on the belt never touch each other', () => {
  const live = createWorld(1, dice(5))
  for (let i = 0; i < 60 * 240; i++) {
    live.update(1 / 60, [])
    const seen = PRODUCTS.map((_, k) => (k + 1) * 8)
      .filter((at) => live.agents[at + 3] > 0)
      .map((at) => live.agents[at])
      .sort((a, b) => a - b)
    seen.slice(1).forEach((x, k) => assert.ok(x - seen[k] > 3.4, `products overlap at ${i}`))
  }
})

test('every request reaches a robot and every service gets traffic', () => {
  const desk = createWorld(0, dice(5))
  const lab = createWorld(2, dice(5))
  const busy = new Set()
  const hit = new Set()
  for (let i = 0; i < 60 * 180; i++) {
    desk.update(1 / 60, [])
    lab.update(1 / 60, [])
    for (let robot = 2; robot <= 5; robot++) if (desk.agents[robot * 8 + 5] > 0.3) busy.add(robot)
    for (let service = 1; service <= 9; service++) if (lab.agents[service * 8 + 5] > 0.4) hit.add(service)
  }
  assert.equal(busy.size, 4)
  assert.equal(hit.size, 9)
})

test('the podium follows the taste of the visitor', () => {
  const live = createWorld(3, dice(3))
  for (let i = 0; i < 600; i++) live.update(1 / 60, [0, 0.2, 1, 0.1, 0.9])
  const heights = [1, 2, 3, 4, 5].map((agent) => live.agents[agent * 8 + 1])
  assert.equal(heights.indexOf(Math.max(...heights)), 2)
})
