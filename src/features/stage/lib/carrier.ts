import * as THREE from 'three'
import { between, DISTANCE, FACE, HOME, PLANET, rowOf, TIME, WORLD } from '@/features/stage/lib/config'
import { type Crate, HEADROOM } from '@/features/stage/lib/crate'
import { findLedge, type Ledge, ledgePoint } from '@/features/stage/lib/ledges'
import { CHAPTERS } from '@/features/stage/lib/palette'
import { stageSignal } from '@/features/stage/lib/signal'
import type { Space } from '@/features/stage/lib/space'
import type { Words } from '@/features/stage/lib/words'

/** Finds a place for the crate, on the page or on the body, and keeps the crate there. */
export function createCarrier(space: Space, crate: Crate, words: Words) {
  const { count, places, paints, tracks, uniforms, route, view, fit, onBody, onScreen, busy } = space
  const place = new THREE.Vector3()
  const foot = new THREE.Vector3()

  /** What carries the crate: something on the page, or a point of the body. */
  let ledge: Ledge | null = null
  const perch = { shape: -1, point: new THREE.Vector3(), track: -1 }
  let ground = ''

  /** Finds a high, steady point on the body, in the space of its shape. */
  function findPerch(shape: number, size: number) {
    const from = shape === WORLD ? rowOf(uniforms.uWorld.value.x) * count : (shape - 1) * count
    const block = (i: number): [x: number, y: number, z: number, wide: number] => {
      const at = (from + i) * 4

      return [places[at]!, places[at + 1]!, places[at + 2]!, places[at + 3]!]
    }
    const reach = size * 0.42

    if (shape === PLANET) {
      return perch.point.set(0, fit.planet * 1.09, 0)
    }

    for (let tries = 0; tries < 24; tries++) {
      const i = Math.floor(Math.random() * count)
      const [x, , z, own] = block(i)

      // Never on the parts that move, on the gate, or on what has not happened yet.
      if (
        own < 0.02 ||
        (shape === WORLD && paints[(from + i) * 2 + 1]) ||
        (shape === TIME && (tracks[i]! > 4 || x > uniforms.uNow.value - size))
      ) {
        continue
      }

      let top = -Infinity
      let front = z
      let many = 0

      for (let k = 0; k < count; k++) {
        const [bx, by, bz, wide] = block(k)

        if (
          wide > 0.02 &&
          Math.abs(bx - x) < reach &&
          Math.abs(bz - z) < reach &&
          (shape !== WORLD || !paints[(from + k) * 2 + 1])
        ) {
          if (by + wide / 2 > top + wide * 0.3) {
            many = 0
            front = bz
          }

          top = Math.max(top, by + wide / 2)
          many++
          front = Math.max(front, bz)
        }
      }

      const [sx, sy] = [onScreen(onBody(shape, place.set(x, top, front))).x, onScreen(place).y]

      if (many > 2 && sx > 40 && sx < view.width - 40 && sy > 84 + (size * HEADROOM * view.height) / view.h) {
        perch.track = shape === TIME ? tracks[i]! : -1

        return perch.point.set(x, top, shape === TIME || shape === WORLD ? z : front)
      }
    }

    return null
  }

  /** Where the support of the crate is now, in world units. Null when it is gone. */
  function support(target: THREE.Vector3) {
    if (perch.shape >= 0) {
      target.copy(perch.point)

      if (perch.track >= 0) {
        target.y += uniforms.uLive.value[perch.track]! * 0.3 * uniforms.uUnit.value
      }

      onBody(perch.shape, target)
      target.y += perch.shape === WORLD ? Math.sin(uniforms.uTime.value * 0.7) * 0.12 : 0

      return route.rests(perch.shape, 0.03) && !busy(perch.shape) && !uniforms.uFly.value && !words.swapping
        ? target
        : null
    }

    const point = ledge && ledgePoint(ledge)
    // The crate stands nearer to the camera, so the visible area is smaller there.
    const near = (DISTANCE - 2.5) / DISTANCE

    return point
      ? target.set((point.x / view.width - 0.5) * view.w * near, (0.5 - point.y / view.height) * view.h * near, 2.5)
      : null
  }

  /** Gives the crate a new support each time it asks for one, and keeps it there. */
  function update() {
    const { chapter } = stageSignal
    const shape = CHAPTERS.indexOf(chapter)

    if (`${chapter}/${stageSignal.project}/${view.width}` !== ground) {
      ground = `${chapter}/${stageSignal.project}/${view.width}`
      crate.leave()
    }

    if (crate.asks) {
      const size = (view.tall ? 0.6 : 0.85) * between(0.8, 1.2)
      // On a phone the text is a sheet over the canvas, so it would cut a crate on a title in half.
      const sheet = view.tall && shape !== HOME
      // The head is too near to the header: its parachute would not show.
      const body =
        shape !== HOME &&
        shape !== FACE &&
        (sheet || Math.random() < 0.5) &&
        route.rests(shape, 0.03) &&
        findPerch(shape, size)

      perch.shape = body ? shape : -1
      ledge =
        body || sheet
          ? null
          : findLedge(chapter, (size * 1.15 * view.height) / view.h, (size * HEADROOM * view.height) / view.h)
      const at = support(foot)

      if (at) {
        crate.arrive(at.x, at.y, at.z, size)
      } else {
        crate.later()
      }
    } else if (crate.shown) {
      const at = support(foot)

      if (at) {
        crate.rest(at.x, at.y, at.z)
      } else {
        crate.leave()
      }
    }
  }

  return {
    update,
    /** True while the crate stands on this shape. */
    uses: (shape: number) => crate.shown && perch.shape === shape,
  }
}
