import { afterEach, expect, test, vi } from 'vitest'
import { createSharpness } from '../src/features/stage/lib/device.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('the initial resolution respects zoom and caps expensive displays', () => {
  for (const [ratio, expected] of [
    [3, 2],
    [1.25, 1.25],
    [0.75, 0.75],
  ] as const) {
    vi.stubGlobal('window', { devicePixelRatio: ratio })
    expect(createSharpness(vi.fn()).ratio).toBe(expected)
  }
})

test('the smallest display works without a fallback renderer', () => {
  vi.stubGlobal('window', { devicePixelRatio: 1 })
  const resize = vi.fn()
  const display = createSharpness(resize)

  for (let frame = 0; frame < 131; frame++) {
    display.watch(60)
  }

  expect(display.ratio).toBe(1)
  expect(resize).not.toHaveBeenCalled()
})

test('startup, background pauses and normal frames preserve the original resolution', () => {
  vi.stubGlobal('window', { devicePixelRatio: 2 })
  const resize = vi.fn()
  const fallback = vi.fn()
  const display = createSharpness(resize, fallback)

  for (let frame = 0; frame < 360; frame++) {
    display.watch(frame < 40 ? 180 : frame % 2 ? 200 : 16)
  }

  expect(display.ratio).toBe(2)
  expect(resize).not.toHaveBeenCalled()
  expect(fallback).not.toHaveBeenCalled()
})

test('sustained slow frames lower resolution before requesting the lightweight renderer', () => {
  vi.stubGlobal('window', { devicePixelRatio: 2 })
  const resize = vi.fn()
  const fallback = vi.fn()
  const display = createSharpness(resize, fallback)

  for (const expected of [1.65, 1.3, 1, 1]) {
    for (let frame = 0; frame < 130; frame++) {
      display.watch(45)
    }

    expect(fallback).not.toHaveBeenCalled()
    display.watch(45)
    expect(display.ratio).toBeCloseTo(expected)
  }

  expect(resize).toHaveBeenCalledTimes(3)
  expect(fallback).toHaveBeenCalledTimes(1)
})
