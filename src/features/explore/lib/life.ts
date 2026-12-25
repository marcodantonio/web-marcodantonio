import type { Scene } from '@/features/explore/lib/scene'
import { directionAt, type Track } from '@/features/explore/lib/track'
import { createUpdraft } from '@/features/explore/lib/updraft'
import type { Other } from '@/features/explore/lib/vehicle'
import { CELL, MIDDLE, type World } from '@/features/explore/lib/world'

/** Cars on the track while nobody drives, and how fast they go: points of the line in one second. */
const [CARS, RATE] = [3, 9]
const PUFFS = 4
const GULLS = 9

/** Everything that moves by itself: on the water, on the land and in the air. */
export function createLife(world: World, scene: Scene, track: Track) {
  const { flock, uniforms } = scene
  const {
    crater,
    lantern,
    floor,
    life: { boats, drones, clouds, balloons, gulls, whales },
  } = world.plan
  /** Where the boats are now, so the visitor can hit them. */
  const fleet: Other[] = boats.map(([x, z]) => ({ x, z, push: { x: 0, z: 0 } }))
  /** How far a hit moved each boat from its way. */
  const drifts = boats.map(() => ({ x: 0, z: 0 }))
  const updraft = createUpdraft(world, scene)
  let before = 0
  const setBoat = flock('boat', boats.length)
  const setCar = flock('car', CARS)
  const setDancers = flock('dancers')
  const setDrone = flock('drone', drones.length)
  const setCloud = flock('cloud', clouds.length)
  const setPuff = flock('cloud', PUFFS)
  const setBalloon = flock('balloon', balloons.length)
  const setGull = flock('gull', GULLS)
  const setWhale = flock('whale')
  const setBeam = flock('beam')

  function sail(time: number) {
    const seconds = Math.min(0.05, Math.max(0, time - before))

    before = time
    boats.forEach(([x, z, wide, deep], i) => {
      const at = time * (0.09 + i * 0.012) + i * 2

      const { push } = fleet[i]!
      const drift = drifts[i]!

      for (const axis of ['x', 'z'] as const) {
        drift[axis] = (drift[axis] + push[axis] * seconds) * Math.exp(-seconds * 0.35)
        push[axis] *= Math.exp(-seconds * 1.8)
      }

      const [nowX, nowZ] = [x + Math.cos(at) * wide + drift.x, z + Math.sin(at) * deep + drift.z]

      Object.assign(fleet[i]!, { x: nowX, z: nowZ })
      setBoat(
        {
          x: nowX,
          z: nowZ,
          y: Math.sin(time * 1.3 + i) * (0.08 + uniforms.uRain.value * 0.3),
          turn: Math.atan2(-Math.sin(at) * wide, Math.cos(at) * deep),
          roll:
            Math.sin(time + i) * (0.05 + uniforms.uRain.value * 0.16) +
            Math.sin(time * 8) * Math.min(0.3, Math.hypot(push.x, push.z) * 0.04),
        },
        i
      )
    })
  }

  function race(time: number, open: boolean) {
    const { line } = track

    for (let i = 0; i < CARS; i++) {
      const at = (time * RATE + (i * line.length) / CARS) % line.length
      const [now, next] = [line[Math.floor(at)]!, line[Math.floor(at + 1) % line.length]!]
      const part = at % 1

      setCar(
        {
          x: now[0] + (next[0] - now[0]) * part,
          y: 1.6,
          z: now[1] + (next[1] - now[1]) * part,
          turn: directionAt(track, Math.floor(at)),
          cell: open ? CELL * 0.8 : 0,
        },
        i
      )
    }
  }

  function dance(time: number) {
    setDancers({
      x: floor.x + Math.cos(time * 0.4) * 5,
      y: floor.y * CELL,
      z: floor.z - 10 + Math.sin(time * 0.4) * 1.5,
      turn: time * 1.3,
      cell: 0.1,
    })
  }

  function fly(time: number) {
    drones.forEach(([x, y, z], i) => {
      const at = time * 0.13 + i * 1.7

      setDrone(
        {
          x: x + Math.cos(at) * (22 + i * 3),
          y: y + Math.sin(time * 1.5 + i) * 0.5,
          z: z + Math.sin(at * 2) * 9,
          turn: -at,
          lean: 0.12,
          cell: 0.16,
        },
        i
      )
    })
    balloons.forEach(([x, y, z], i) => {
      setBalloon(
        {
          x: x + Math.sin(time * 0.05 + i) * 8,
          y: y + Math.sin(time * 0.4 + i * 2) * 1.2,
          z: z + Math.cos(time * 0.06 + i) * 5,
          turn: time * 0.08 + i,
          cell: 0.32,
        },
        i
      )
    })

    for (let i = 0; i < GULLS; i++) {
      const at = time * (0.24 + (i % 3) * 0.05) + i * 0.7
      const [x, z, far] = gulls[i % 3]!

      setGull(
        {
          x: x + Math.cos(-at) * (far + i),
          y: 22 + (i % 4) * 1.5 + Math.sin(time * 0.9 + i),
          z: z + Math.sin(-at) * (far + i) * 0.8,
          turn: at + Math.PI,
          roll: Math.sin(time * 6 + i) * 0.3,
          cell: 0.17,
        },
        i
      )
    }
  }

  function drift(time: number) {
    clouds.forEach((z, i) => {
      // A cloud grows, crosses the map and gets small again.
      const trip = ((time * (1.2 + i * 0.2) + i * 67) % 420) / 420

      setCloud(
        {
          x: MIDDLE.x - 260 + trip * 560,
          y: 84 + (i % 3) * 8,
          z,
          cell: (0.6 + (i % 3) * 0.2) * Math.min(1, trip * 12, (1 - trip) * 12),
        },
        i
      )
    })

    for (let i = 0; i < PUFFS; i++) {
      const rise = (time * 0.07 + i / PUFFS) % 1

      setPuff(
        {
          x: crater[0] + rise * 9 + Math.sin(rise * 7 + i) * 1.5,
          y: 19 + rise * 26,
          z: crater[1] - rise * 3,
          turn: i,
          cell: Math.sin(rise * Math.PI) * 0.36,
        },
        i
      )
    }
  }

  /** The whale comes up, blows and goes down. */
  function jump(time: number) {
    const at = (time % 16) / 5
    const [x, z] = whales[Math.floor(time / 16) % whales.length]!

    setWhale({
      x: x + at * 9,
      y: at < 1 ? Math.sin(at * Math.PI) * 6 - 4 : -30,
      z,
      turn: Math.PI / 2,
      lean: (at - 0.5) * 1.7,
      cell: 0.3,
    })
  }

  return {
    fleet,
    dispose: updraft.dispose,
    /** `open` is true while no visitor drives on the track. */
    update(time: number, open: boolean) {
      sail(time)
      race(time, open)
      dance(time)
      fly(time)
      drift(time)
      jump(time)
      updraft.update(time)
      setBeam({
        x: lantern[0],
        y: lantern[1],
        z: lantern[2],
        turn: time * 0.6,
        cell: uniforms.uNight.value > 0.5 ? CELL * 1.5 : 0,
      })
    },
  }
}
