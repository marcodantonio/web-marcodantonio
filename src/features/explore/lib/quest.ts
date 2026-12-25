import * as THREE from 'three'
import { type MissionId, MISSIONS, STEPS } from '@/features/explore/lib/missions'
import type { Puffs } from '@/features/explore/lib/puffs'
import type { Scene } from '@/features/explore/lib/scene'
import { load, save } from '@/features/explore/lib/store'
import { CELL, heightAt, type World } from '@/features/explore/lib/world'

/** Meters to a light where the step is done. A boat needs more space. */
const [REACH, WIDE] = [4, 9]
/** Meters: the light is this high, and this wide. */
const [HIGH, THICK] = [46, 1.5]
const GOLD = ['#ffc21a', '#fff3c4', '#7ff6ff']

export type QuestHud = { id: MissionId; step: number; of: number; /** Meters, in steps of five. */ far: number }
type QuestOptions = { world: World; scene: Scene; puffs: Puffs; onStep: () => void; onDone: (id: MissionId) => void }

/** The missions: a tall light shows where to go, and at the end the page tells about a project. */
export function createQuest({ world, scene, puffs, onStep, onDone }: QuestOptions) {
  const done = new Set(load<MissionId[]>('missions', []).filter((id) => MISSIONS.includes(id)))
  const geometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const material = new THREE.MeshBasicMaterial({
    color: 0xffd65c,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    toneMapped: false,
  })
  const light = new THREE.Mesh(geometry, material)
  const setCoin = scene.flock('coin')
  let now: { id: MissionId; step: number; far: number } | null = null

  light.visible = false
  scene.add(light)

  function spotOf({ id, step }: { id: MissionId; step: number }) {
    const [x, z] = STEPS[id][step]!

    return heightAt(world, x, z) < 0
      ? { x, z, y: 0, reach: WIDE }
      : { x, z, y: heightAt(world, x, z) * CELL, reach: REACH }
  }

  function stop() {
    now = null
    light.visible = false
    setCoin({ x: 0, y: 0, z: 0, cell: 0 })
  }

  stop()

  return {
    stop,
    start(id: MissionId) {
      now = { id, step: 0, far: Infinity }
    },
    /** The missions that this browser finished. */
    get done(): MissionId[] {
      return [...done]
    },
    get hud(): QuestHud | null {
      return (
        now && {
          id: now.id,
          step: now.step,
          of: STEPS[now.id].length,
          far: Number.isFinite(now.far) ? Math.ceil(now.far / 5) * 5 : 0,
        }
      )
    },
    /** Where the visitor should go, or null. */
    get goal() {
      return now && spotOf(now)
    },
    update(time: number, hereX: number, hereZ: number, ready: boolean) {
      if (!now) {
        return
      }

      const { x, y, z, reach } = spotOf(now)

      now.far = Math.hypot(hereX - x, hereZ - z)
      light.visible = true
      light.position.set(x, y, z)
      light.rotation.y = time * 0.7
      light.scale.set(THICK + Math.sin(time * 3) * 0.2, HIGH, THICK + Math.sin(time * 3) * 0.2)
      setCoin({ x, y: y + 2.6 + Math.sin(time * 2) * 0.25, z, turn: time * 2, cell: 0.32 })

      if (!ready || now.far > reach) {
        return
      }

      puffs.burst({ x, y: y + 2, z, colors: GOLD, count: 60, speed: 8, up: 14, size: 0.35, seconds: 1.6 })

      if (now.step + 1 < STEPS[now.id].length) {
        now.step += 1
        now.far = Infinity
        onStep()
      } else {
        const { id } = now

        done.add(id)
        save('missions', [...done])
        stop()
        onDone(id)
      }
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
