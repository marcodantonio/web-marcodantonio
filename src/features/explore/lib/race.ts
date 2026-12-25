import type { Puffs } from '@/features/explore/lib/puffs'
import { newLook, type Scene } from '@/features/explore/lib/scene'
import { load, save } from '@/features/explore/lib/store'
import { createLaps, directionAt, LAPS, type Track, trackAt } from '@/features/explore/lib/track'
import type { Vehicle } from '@/features/explore/lib/vehicle'
import { CELL, heightAt, type World } from '@/features/explore/lib/world'

/** Meters to the start line where a race begins, and where a new one can begin. */
const [NEAR, AWAY] = [5, 16]
const COUNTDOWN = 3.4
/** The race ends when the car is this far from the track. */
const LOST = 32
/** Seconds between two places of the ghost. */
const BEAT = 0.1
const CONFETTI = ['#ff3f7f', '#ffc21a', '#7ff6ff', '#7a3ff2', '#ffffff']

type Place = [x: number, z: number, angle: number]
type Ghost = { ms: number; places: Place[] }
export type RaceHud = { kind: 'race'; count: number; lap: number; laps: number; ms: number; best: number | null }
type RaceOptions = {
  world: World
  track: Track
  scene: Scene
  puffs: Puffs
  vehicle: Vehicle
  onEnd: (ms: number) => void
}

/** The race against the clock and against the ghost of the best race of this browser. */
export function createRace({ world, track, scene, puffs, vehicle, onEnd }: RaceOptions) {
  const look = newLook()
  const setGhost = scene.flock('car', 1, look)
  const [startX, startZ] = track.line[track.start]!
  const side = directionAt(track, track.start)
  let ghost = load<Ghost | null>('ghost', null)
  let run: { seconds: number; laps: ReturnType<typeof createLaps>; places: Place[] } | null = null
  /** After a race the car must leave the line first. */
  let armed = true

  look.uGhost.value = 1

  function finish(ms: number, places: Place[]) {
    if (!ghost || ms < ghost.ms) {
      ghost = { ms, places }
      save('ghost', ghost)
    }

    puffs.burst({
      x: vehicle.at.x,
      y: 3,
      z: vehicle.at.z,
      colors: CONFETTI,
      count: 90,
      speed: 12,
      up: 14,
      size: 0.4,
      seconds: 2,
    })
    stop()
    onEnd(ms)
  }

  function stop() {
    run = null
    armed = false
  }

  function drawGhost(seconds: number) {
    const now = ghost?.places[Math.floor(seconds / BEAT)]
    const next = ghost?.places[Math.floor(seconds / BEAT) + 1]

    if (!run || !now || !next) {
      return setGhost({ x: 0, y: 0, z: 0, cell: 0 })
    }

    const part = (seconds / BEAT) % 1
    const [x, z] = [now[0] + (next[0] - now[0]) * part, now[1] + (next[1] - now[1]) * part]

    setGhost({ x, y: Math.max(0.2, heightAt(world, x, z) * CELL), z, turn: now[2], cell: CELL * 0.8 })
  }

  return {
    stop,
    /** True while the car waits for the start. */
    get holds() {
      return run !== null && run.seconds < 0
    },
    get hud(): RaceHud | null {
      return (
        run && {
          kind: 'race',
          count: Math.max(0, Math.ceil(-run.seconds)),
          lap: run.laps.lap,
          laps: LAPS,
          ms: Math.max(0, Math.round(run.seconds * 1000)),
          best: ghost?.ms ?? null,
        }
      )
    },
    update(seconds: number, drives: boolean) {
      const { x, z } = vehicle.at
      const far = Math.hypot(x - startX, z - startZ)

      armed ||= far > AWAY

      if (!drives) {
        run = null
      } else if (!run && armed && far < NEAR && !vehicle.changes) {
        run = { seconds: -COUNTDOWN, laps: createLaps(track), places: [] }
      }

      if (run) {
        run.seconds += seconds

        if (run.seconds < 0) {
          vehicle.hold(startX, startZ, side)
        } else {
          const place = trackAt(track, x, z)

          if (run.places.length <= run.seconds / BEAT) {
            run.places.push([
              Math.round(x * 100) / 100,
              Math.round(z * 100) / 100,
              Math.round(vehicle.angle * 100) / 100,
            ])
          }

          if (place.far < LOST) {
            run.laps.pass(place.index)
          } else {
            stop()
          }

          if (run?.laps.done) {
            finish(Math.round(run.seconds * 1000), run.places)
          }
        }
      }

      drawGhost(run?.seconds ?? -1)
    },
  }
}
