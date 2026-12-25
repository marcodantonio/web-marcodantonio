import { Vector3 } from 'three'
import { between } from '@/features/stage/lib/config'
import type { Space } from '@/features/stage/lib/space'

/** Small random events, so the body is never the same twice. */
export function createMoods({ uniforms, route }: Space) {
  const mood = new Vector3()
  let calm = between(2, 4)
  let rested = false

  return function update(delta: number) {
    const { uMoment, uMood, uFlight, uProgress } = uniforms

    if (uMoment.value.x > 0) {
      uMoment.value.x += delta / 1.8

      if (uMoment.value.x >= 1) {
        uMoment.value.x = 0
        calm = between(1.6, 5)
      }
    } else if ((calm -= delta) < 0) {
      uMoment.value.set(0.001, Math.random())
      mood.set(between(-1, 1), between(-1, 1), between(-1, 1))
    }

    uMood.value.lerp(mood, 1 - Math.exp(-0.5 * delta))

    // Choose the next path while no block is in flight.
    if (route.leap || Math.abs(uProgress.value - Math.round(uProgress.value)) > 0.004) {
      rested = false
    } else if (!rested) {
      rested = true
      uFlight.value.set(between(-1.1, 1.1), between(0.6, 1.7), between(-3, 3))
    }
  }
}
