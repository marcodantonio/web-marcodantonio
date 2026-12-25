import * as THREE from 'three'
import { FACE, STACK, VISION, WORLD } from '@/features/stage/lib/config'
import type { Crate } from '@/features/stage/lib/crate'
import { type Sighting, stageSignal } from '@/features/stage/lib/signal'
import type { Space } from '@/features/stage/lib/space'
import type { Visitors } from '@/features/stage/lib/visitors'
import { PRODUCTS, STRIDE } from '@/features/stage/lib/worlds'

type SightingsOptions = { space: Space; crate: Crate | null; visitors: Visitors | null; products: () => Float32Array }

/** Screen boxes of the things that the camera sees. `products` gives the agents of the vision project. */
export function createSightings({ space, crate, visitors, products }: SightingsOptions) {
  const { uniforms, route, fit, onBody, onScreen } = space
  const place = new THREE.Vector3()

  /** Screen box of one skill. */
  function skillBox(index: number) {
    const { x, y, z, w, h } = fit.boxes[index]!
    const at = onScreen(onBody(STACK, place.set(x, y, z)))

    return { x: at.x, y: at.y, width: w * at.unit, height: h * at.unit }
  }

  /** Screen frame around a skill where the shader draws it now: nearer, larger and seen from the side. */
  function skillFrame(index: number) {
    const { x, y, z, w, h, d, group } = fit.boxes[index]!
    const { uTime, uGroup, uSkill, uSkillLift } = uniforms
    const lift = index === uSkill.value ? uSkillLift.value : 0
    const near = 1 - THREE.MathUtils.smoothstep(Math.abs(group - uGroup.value), 0, 0.6)
    const half = (1 + lift * 0.3) / 2
    const up =
      near * 0.3 +
      Math.sin(uTime.value * 0.8 + group * 1.7) * 0.06 +
      (group === 3 ? Math.sin(uTime.value * 1.6 + index * 1.9) * 0.1 : 0)
    const xs: number[] = []
    const ys: number[] = []

    for (let corner = 0; corner < 8; corner++) {
      const at = onScreen(
        onBody(
          STACK,
          place.set(
            x + (corner & 1 ? w : -w) * half,
            y + up + (corner & 2 ? h : -h) * half,
            z + near * 0.5 + lift * 1.6 + (corner & 4 ? d : -d) * half
          )
        )
      )

      xs.push(at.x)
      ys.push(at.y)
    }

    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]

    return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left + 12, height: bottom - top + 12 }
  }

  /** Tells the page what the camera sees, for the detection fit.boxes. */
  function report() {
    const seen: Sighting[] = []
    const see = (name: Sighting['name'], at: THREE.Vector3, w: number, h: number) => {
      const { x, y, unit } = onScreen(at)

      seen.push({ name, x, y, width: w * unit, height: h * unit })
    }

    if (route.rests(FACE)) {
      see('face', onBody(FACE, place.set(0, fit.face * 0.02, 0)), fit.face * 0.72, fit.face * 0.94)
    }

    // The second project is computer vision, so its products are under detection.
    if (route.rests(WORLD, 0.12) && uniforms.uWorld.value.x === VISION && !uniforms.uFly.value) {
      const agents = products()

      PRODUCTS.forEach((name, i) => {
        const at = (i + 1) * STRIDE
        const [x, y, z, scale] = [agents[at]!, agents[at + 1]!, agents[at + 2], agents[at + 3]!]
        const tall = name === 'jar' ? 2.2 : name === 'tube' ? 3.6 : 4.8

        if (scale > 0.6) {
          onBody(WORLD, place.set(x, y + (tall / 2) * scale, z).multiplyScalar(fit.cell))
          see(name, place, fit.cell * scale * 3.9, fit.cell * scale * (tall + 1.3))
        }
      })
    }

    if (route.rests(STACK, 0.12) && stageSignal.skill >= 0) {
      seen.push({ name: 'skill', index: stageSignal.skill, ...skillFrame(stageSignal.skill) })
    }

    if (crate?.ready) {
      see('crate', crate.position, crate.size * 1.7, crate.size * 1.7)
    }

    visitors?.seen.forEach(({ name, position, size }) => see(name, position, size, size * 0.8))
    stageSignal.seen = seen
  }

  return { skillBox, report }
}

export type Sightings = ReturnType<typeof createSightings>
