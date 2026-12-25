import * as THREE from 'three'
import { ACROSS_AXIS, AWAY, LOOK, PLANET, SWAY, TILT, UP, WORLD } from '@/features/stage/lib/config'
import type { Space } from '@/features/stage/lib/space'

/** How each shape turns: by itself, to the pointer, and by the hand of the visitor. */
export function createTurns({ uniforms, camera, fit, worldSide, busy }: Space) {
  /** Turn of each shape without the pointer, and the turn that the visitor gave it. */
  const base = TILT.map(([, y], i) => y * AWAY[i]!)
  const spin = TILT.map(() => ({ turn: 0, speed: 0 }))
  const place = new THREE.Vector3()
  /** Height of the jump of a world that was pushed. */
  let hop = 0

  /** Marks the place of the click on the turning planet. */
  function openVent() {
    const { uTap } = uniforms
    const middle = uniforms.uCenters.value[PLANET]!
    const turn = uniforms.uTurns.value[PLANET]!
    const ray = new THREE.Ray(
      camera.position.clone(),
      new THREE.Vector3(uTap.value.x, uTap.value.y, 0).sub(camera.position).normalize()
    )
    const hit =
      ray.intersectSphere(new THREE.Sphere(middle, fit.planet), place) ?? ray.closestPointToPoint(middle, place)

    uniforms.uVent.value
      .copy(hit)
      .sub(middle)
      .applyAxisAngle(ACROSS_AXIS, -turn.x)
      .applyAxisAngle(UP, -turn.y - uniforms.uTime.value * 0.12)
      .normalize()
  }

  /** Extra tilt of the planet, so that the volcano stands on its upper edge. */
  let lean = 0

  /** Turns the planet to show its volcano from the side. */
  function showVent(delta: number) {
    const { uVent, uTime, uTurns } = uniforms
    const { x, y, z } = uVent.value
    const shows = busy(PLANET) && uniforms.uTap.value.z < 6.6
    const ease = 1 - Math.exp(-3 * delta)

    lean += ((shows ? Math.asin(y) - 0.72 - TILT[PLANET][0] : 0) - lean) * ease

    if (shows && turns.held !== PLANET) {
      const gap = 0.42 - Math.atan2(x, z) - uTurns.value[PLANET]!.y - uTime.value * 0.12

      spin[PLANET]!.turn += Math.atan2(Math.sin(gap), Math.cos(gap)) * ease
    }
  }

  /** Sets the turn of each shape: its own, the slow swing, the pointer and the hand of the visitor. */
  function update(delta: number, look: THREE.Vector2) {
    const swing = Math.sin(uniforms.uTime.value * 0.3)

    showVent(delta)

    uniforms.uTurns.value.forEach((turn, i) => {
      const own = spin[i]!

      if (turns.held !== i) {
        own.turn += own.speed * delta
        own.speed *= Math.exp(-2.2 * delta)

        // A world comes back to its front. A planet has no front.
        if (i === WORLD && Math.abs(own.speed) < 2.5) {
          const front = Math.round(own.turn / (Math.PI * 2)) * Math.PI * 2

          own.turn += (front - own.turn) * (1 - Math.exp(-2.4 * delta))
        }
      }

      turn.x = TILT[i]![0] + look.x * LOOK[i]! + (i === PLANET ? lean : 0)
      turn.y = base[i]! + swing * SWAY[i]! + look.y * LOOK[i]! + own.turn
    })
  }

  const turns = {
    /** Shape in the hand of the visitor, or -1. */
    held: -1,
    openVent,
    update,
    drag(turn: number) {
      spin[turns.held]!.turn += turn
      spin[turns.held]!.speed = turn * 40
    },
    /** A world takes the push, turns once around and jumps. */
    push(from: number) {
      spin[WORLD]!.speed = from > uniforms.uCenters.value[WORLD]!.x ? -11 : 11
      hop = 1
    },
    /** Moves the world to the free side of the page. */
    settle(ease: number) {
      uniforms.uCenters.value[WORLD]!.x += (fit.worldX * worldSide() - uniforms.uCenters.value[WORLD]!.x) * ease
      base[WORLD]! += (-0.5 * worldSide() - base[WORLD]!) * ease
    },
    jump(delta: number) {
      hop = Math.max(0, hop - delta / 0.8)
      uniforms.uCenters.value[WORLD]!.y = fit.worldY + Math.sin(hop * Math.PI) * 1.3
    },
  }

  return turns
}

export type Turns = ReturnType<typeof createTurns>
