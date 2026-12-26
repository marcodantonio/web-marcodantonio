/// <reference lib="dom" />

import { afterEach, expect, test, vi } from 'vitest'
import { hasWebGL2, watchThreeCanvas } from '../src/lib/three-lifecycle'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('probes a temporary canvas and releases its context when supported', () => {
  const loseContext = vi.fn()
  const getContext = vi
    .fn()
    .mockReturnValueOnce({ getExtension: () => ({ loseContext }) })
    .mockReturnValueOnce({ getExtension: () => null })
    .mockReturnValueOnce(null)
    .mockImplementationOnce(() => {
      throw new Error('blocked')
    })

  vi.stubGlobal('document', { createElement: () => ({ getContext }) })
  expect(hasWebGL2()).toBe(true)
  expect(getContext).toHaveBeenCalledWith('webgl2')
  expect(loseContext).toHaveBeenCalledOnce()
  expect(hasWebGL2()).toBe(true)
  expect(hasWebGL2()).toBe(false)
  expect(hasWebGL2()).toBe(false)
})

test('tracks motion changes and releases listeners before falling back once', () => {
  const canvas = new EventTarget()
  const motion = Object.assign(new EventTarget(), { matches: false })
  const media = vi.fn(() => motion)
  const update = vi.fn()
  const fallback = vi.fn()
  const cleanup = vi.fn()

  vi.stubGlobal('matchMedia', media)
  const life = watchThreeCanvas(canvas, fallback, update)

  life.signal.addEventListener('abort', cleanup)
  expect(media).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
  expect(life.motion.matches).toBe(false)
  motion.matches = true
  motion.dispatchEvent(new Event('change'))
  expect(life.motion.matches).toBe(true)
  expect(update).toHaveBeenCalledOnce()
  canvas.dispatchEvent(new Event('webglcontextlost'))
  canvas.dispatchEvent(new Event('webglcontextlost'))
  motion.dispatchEvent(new Event('change'))
  life.dispose()
  expect(cleanup).toHaveBeenCalledOnce()
  expect(cleanup).toHaveBeenCalledBefore(fallback)
  expect(fallback).toHaveBeenCalledOnce()
  expect(update).toHaveBeenCalledOnce()
})

test('unmount detaches context loss without triggering fallback', () => {
  const canvas = new EventTarget()
  const fallback = vi.fn()

  vi.stubGlobal('matchMedia', () => new EventTarget())
  const life = watchThreeCanvas(canvas, fallback)

  life.dispose()
  canvas.dispatchEvent(new Event('webglcontextlost'))
  expect(life.signal.aborted).toBe(true)
  expect(fallback).not.toHaveBeenCalled()
})
