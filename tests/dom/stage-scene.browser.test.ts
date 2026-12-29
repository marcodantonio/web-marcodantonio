import { Scene, Vector3 } from 'three'
import { expect, test, vi } from 'vitest'
import { createArm } from '../../src/features/stage/lib/arm'
import { createCrate } from '../../src/features/stage/lib/crate'
import { createSketch } from '../../src/features/stage/lib/sketch'
import { createSpace } from '../../src/features/stage/lib/space'
import { createVisitors } from '../../src/features/stage/lib/visitors'

function stage() {
  const count = 48 * 48

  return createSpace({
    theme: 'dark',
    mask: { width: 8, height: 4, data: new Uint8Array(32).fill(1) },
    skills: [13, 13, 11, 4, 5],
    face: { side: 48, data: new Float32Array(count).fill(0.5), colors: new Float32Array(count * 3).fill(0.5) },
    touch: false,
    flat: true,
    still: false,
  })
}

test('the fallback paints each chapter, switches foreground and clears the canvas on disposal', () => {
  const space = stage()
  const canvas = document.createElement('canvas')
  const front = document.createElement('canvas')
  const sketch = createSketch(canvas, front, space)
  const { uniforms } = space
  const painted = () => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.some(Boolean)

  try {
    uniforms.uIntro.value = 1
    uniforms.uWorld.value.set(0, 1)
    uniforms.uFly.value = 0.5

    for (const [width, height] of [
      [360, 720],
      [960, 540],
    ] as const) {
      space.layout(width, height)
      sketch.resize(width, height)
      expect(space.view.tall).toBe(width < height)

      for (let chapter = 0; chapter <= 6; chapter++) {
        uniforms.uProgress.value = chapter
        uniforms.uTapOn.value = chapter
        uniforms.uTap.value.z = 2
        sketch.draw(0, false)
        expect(front.width).toBe(0)
        expect(painted(), 'chapter ' + chapter).toBe(true)

        if (chapter < 6) {
          uniforms.uProgress.value += 0.5
          sketch.draw(0, true)
          expect(front.width).toBe(canvas.width)
          expect(painted()).toBe(true)
        }
      }
    }
  } finally {
    sketch.dispose()
    space.dispose()
  }

  expect(painted()).toBe(false)
})

test('only a smashed crate credits a single coin after its flight', () => {
  const credit = vi.fn()
  const crate = createCrate(new Scene(), credit)

  function advance(seconds: number) {
    for (let frame = 0; frame < seconds * 60; frame++) {
      crate.update(1 / 60)
    }
  }

  try {
    advance(5)
    expect(crate.asks).toBe(true)
    crate.later()
    expect(crate.asks).toBe(false)
    advance(1)
    expect(crate.asks).toBe(true)
    crate.arrive(1, 0, 0, 1)
    crate.hover(true)
    advance(6)
    expect(crate.position.x).toBeCloseTo(1)
    crate.leave()
    advance(1)
    expect(crate.shown).toBe(false)
    advance(8)
    expect(crate.asks).toBe(true)
    crate.arrive(0, 0, 0, 1)
    advance(5)
    expect(crate.ready).toBe(true)
    expect(['birds', 'fruit']).toContain(crate.smash())
    expect(crate.ready).toBe(false)
    advance(1)
    expect(credit).not.toHaveBeenCalled()
    advance(4)
    expect(credit).toHaveBeenCalledTimes(1)
    expect(crate.asks).toBe(true)
  } finally {
    crate.dispose()
  }
})

test('released birds perch during feeding and leave before the hand retracts', () => {
  const space = stage()
  space.layout(1200, 800)
  const scene = new Scene()
  const visitors = createVisitors(scene)
  const arm = createArm(scene, space, visitors)
  const { w, h } = space.view

  try {
    visitors.update(0, w, h, 0, false)
    visitors.release(new Vector3())
    const bird = visitors.find(() => true)!
    expect(bird.kind).toBe('parrot')
    arm.answer(bird)
    expect(arm.busy).toBe(true)
    let perched = false

    for (let frame = 0; frame < 600 && arm.shows; frame++) {
      arm.update(1 / 60)
      visitors.update(1 / 60, w, h, 0, false)
      perched ||= Boolean(bird.perch)
    }

    expect(perched).toBe(true)
    expect(visitors.sees(bird)).toBe(false)
    expect(arm.busy).toBe(false)
  } finally {
    arm.dispose()
    visitors.dispose()
    space.dispose()
  }
})

test('targeting a drone prevents a second selection and clears the scene after impact', () => {
  const space = stage()
  space.layout(1200, 800)
  const scene = new Scene()
  const visitors = createVisitors(scene)
  const arm = createArm(scene, space, visitors)
  const { w, h } = space.view
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.75)

  function advance(frames: number) {
    for (let frame = 0; frame < frames; frame++) {
      visitors.update(1 / 60, w, h, 1, false)
      arm.update(1 / 60)
    }
  }

  try {
    advance(420)
    const drone = visitors.find(() => true)!
    expect(drone.kind).toBe('drone')
    expect(visitors.sees(drone)).toBe(true)
    arm.answer(drone)
    expect(visitors.find(() => true)).toBeUndefined()
    advance(30)
    expect(arm.busy).toBe(true)
    expect(visitors.sees(drone)).toBe(true)
    advance(60)
    expect(visitors.sees(drone)).toBe(false)
    expect(arm.shows).toBe(true)
    advance(180)
    expect(arm.shows).toBe(false)
  } finally {
    random.mockRestore()
    arm.dispose()
    visitors.dispose()
    space.dispose()
  }
})
