import { test } from 'vitest'
import assert from 'node:assert/strict'
import { maskShape, PHOTO, planetShape, portraitShape } from '../src/features/stage/lib/shapes.ts'
import { createRoute } from '../src/features/stage/lib/route.ts'
import { freeSpot } from '../src/features/stage/lib/ledges.ts'
import { stackShape } from '../src/features/stage/lib/stack.ts'
import { activeAt, FIRST, playheadAt, snapTime, TRACKS, trackShape } from '../src/features/stage/lib/timeline.ts'
import { scramble } from '../src/lib/scramble.ts'
import { stageProgress } from '../src/features/stage/lib/progress.ts'
import { CHAPTERS, contrast, PAINTS, PALETTES, INK, TEXT_SIDE } from '../src/features/stage/lib/palette.ts'
import { resolveTheme } from '../src/lib/theme.ts'

const N = 48 * 48
const NOW = 2026.97
const SKILLS = [13, 13, 11, 4, 5]
const relief = { side: 48, data: Float32Array.from({ length: N }, (_, i) => (i % 48 > 12 && i % 48 < 36 ? 0.5 : 0)) }

test('every shape places and paints every block', () => {
  const mask = { width: 8, height: 4, data: new Uint8Array(32).fill(1) }
  for (const { data, kinds } of [
    portraitShape(N, 6, relief),
    trackShape(N, NOW, 17),
    stackShape(N, SKILLS, 9),
    stackShape(4096, SKILLS, 9),
    planetShape(N, 3),
    maskShape(N, mask, 10),
  ]) {
    const n = kinds.length
    assert.ok([N, 4096].includes(n) && data.length === n * 4 && data.every(Number.isFinite))
    assert.ok(kinds.every((kind) => Number.isInteger(kind) && kind >= 0 && kind <= PHOTO))
    assert.ok(new Set(kinds).size > 1, 'a shape needs more than one color')
  }
})

test('the portrait stands in front of its background', () => {
  const { data, kinds } = portraitShape(N, 6, relief)
  const depth = (photo) =>
    Array.from(kinds, (kind, i) => ((kind === PHOTO) === photo ? data[i * 4 + 2] : null)).filter((z) => z !== null)
  assert.ok(Math.min(...depth(true)) > Math.max(...depth(false)) + 0.5)
})

test('the text changes side at every chapter, except on the timeline', () => {
  const sides = CHAPTERS.slice(1)
    .filter((name) => name !== 'path')
    .map((name) => TEXT_SIDE[name])
  assert.deepEqual(sides, ['left', 'right', 'left', 'right', 'left'])
  for (const name of CHAPTERS) assert.equal(PAINTS[name].length, 6)
})

test('each skill owns its own part of the stack, inside its category', () => {
  const { data, groups, parts, boxes } = stackShape(N, SKILLS, 9)
  assert.equal(boxes.length, 46)
  const owner = new Map()
  parts.forEach((part, i) => {
    if (part < 46) owner.set(part, groups[i])
  })
  assert.equal(owner.size, 46)
  assert.deepEqual([owner.get(0), owner.get(13), owner.get(45)], [0, 1, 4])
  parts.forEach((part, i) => {
    if (part >= 46) return
    const { x, y, z, w, h, d, group } = boxes[part]
    const half = data[i * 4 + 3] / 2 - 1e-4
    assert.equal(group, groups[i])
    ;[
      [x, w],
      [y, h],
      [z, d],
    ].forEach(([middle, wide], axis) => assert.ok(Math.abs(data[i * 4 + axis] - middle) + half <= wide / 2 + 1e-3))
  })
})

test('the timeline is in order and shows what happens at the same time', () => {
  const starts = TRACKS.map(({ from }) => from)
  assert.deepEqual(
    starts,
    [...starts].sort((x, y) => x - y)
  )
  const names = (when) => activeAt(when, NOW).map((i) => TRACKS[i].id)
  assert.deepEqual(names(2024), ['bsc', 'aptar'])
  assert.deepEqual(names(2025.1), ['bsc', 'thesis', 'netsons'])
  assert.deepEqual(names(2026.5), ['netsons'])
  assert.deepEqual(names(NOW), ['netsons', 'msc'])
  let last = FIRST
  for (let p = 0; p <= 1; p += 0.01) {
    const when = playheadAt(p, NOW)
    assert.ok(when >= last)
    last = when
  }
  assert.ok(Math.abs(playheadAt(1, NOW) - NOW) < 1e-9)
})

test('an anchored date snaps to a start, an end or a month', () => {
  assert.equal(snapTime(2025.03, NOW), 2025)
  assert.equal(snapTime(2024.63, NOW), 2024.6)
  assert.ok(Math.abs(snapTime(2024.02, NOW) - 2024) < 1e-9)
  for (let when = 2023; when <= NOW; when += 0.01) {
    const at = snapTime(when, NOW)
    assert.ok(at >= 2023 && at <= NOW && Math.abs(at - when) <= 0.1)
  }
})

test('a jump over many chapters is one direct change', () => {
  const route = createRoute(0)
  let seen = 0
  for (let i = 0; i < 400; i++) {
    route.update(1 / 60, 6)
    if (route.leap > 0) assert.deepEqual([route.at, route.goal], [0, 6], `frame ${(seen = i)}`)
  }
  assert.ok(seen > 60 && Math.abs(route.at - 6) < 0.01)
  const near = createRoute(2)
  for (let i = 0; i < 90; i++) {
    near.update(1 / 60, 3)
    assert.equal(near.leap, 0)
  }
  assert.ok(Math.abs(near.at - 3) < 0.01)
})

test('a crate always gets a free place on a surface', () => {
  const surface = { left: 100, right: 400, top: 300 }
  const label = { left: 90, right: 250, top: 230, bottom: 280 }
  for (let i = 0; i < 50; i++) {
    const spot = freeSpot([surface], [label], 80, Math.random)
    assert.ok(spot && spot.x - 40 >= 250 && spot.x + 40 <= 400)
  }
  assert.equal(freeSpot([surface], [{ left: 0, right: 900, top: 230, bottom: 280 }], 80, Math.random), null)
})

test('scrambled text keeps its spaces and almost its width', () => {
  const width = (letter) => (letter === 'i' || letter === '|' ? 4 : letter === 'm' || letter === 'W' ? 14 : 9)
  const text = 'mini timeline mmmm iiii'
  const long = (value) => Array.from(value).reduce((sum, letter) => sum + width(letter), 0)
  for (let run = 0; run < 500; run++) {
    const noise = scramble(text, width, Math.random)
    assert.equal(noise.length, text.length)
    Array.from(text).forEach((letter, i) => assert.equal(noise[i] === ' ', letter === ' '))
    assert.ok(Math.abs(long(noise) - long(text)) <= 10, noise)
  }
})

test('stage progress is continuous and ends on the last shape', () => {
  const tops = [0, 1000, 2200, 6000]
  let last = 0
  for (let y = 0; y <= 6000; y += 25) {
    const value = stageProgress(y, 900, tops)
    assert.ok(value >= last && value - last < 0.1)
    last = value
  }
  assert.equal(stageProgress(0, 900, tops), 0)
  assert.equal(last, 3)
})

test('text stays readable on every ground in both themes', () => {
  for (const theme of ['light', 'dark'])
    for (const [name, p] of Object.entries(PALETTES[theme])) {
      assert.ok(contrast(INK[theme], p.ground) >= 7, `${theme}/${name} ink ${contrast(INK[theme], p.ground)}`)
      assert.ok(contrast(p.signal, p.ground) >= 4.5, `${theme}/${name} signal ${contrast(p.signal, p.ground)}`)
    }
})

test('auto theme follows the system and explicit choices win', () => {
  assert.equal(resolveTheme('auto', true), 'dark')
  assert.equal(resolveTheme('auto', false), 'light')
  assert.equal(resolveTheme('light', true), 'light')
  assert.equal(resolveTheme('dark', false), 'dark')
})
