import { explode, smoke } from '@/features/explore/lib/crash'
import { type Berth, findBerth, GANGWAY, landNear } from '@/features/explore/lib/dock'
import { BLOCK } from '@/features/explore/lib/figure'
import type { Puffs } from '@/features/explore/lib/puffs'
import { newLook, type Scene } from '@/features/explore/lib/scene'
import { calmWater, currentAt, farFrom, PULL, waterAt } from '@/features/explore/lib/whirl'
import { directionAt, type Track, trackAt } from '@/features/explore/lib/track'
import { canSail, CELL, heightAt, nearestFree, type Point, type World } from '@/features/explore/lib/world'

/** How the boat and the car move. Speeds are meters in one second. `grip` is how fast they stop sliding, `probes` the points that must stay free (side, ahead). */
const KINDS = {
  boat: {
    push: 9,
    brake: 9,
    most: 17,
    boost: 25,
    back: 6,
    steer: 1.5,
    grip: 1.6,
    probes: [
      [0, 4],
      [-1.5, 2.4],
      [1.5, 2.4],
      [-1.5, -3.8],
      [1.5, -3.8],
    ],
  },
  car: {
    push: 15,
    brake: 30,
    most: 26,
    boost: 33,
    back: 8,
    steer: 3,
    grip: 7,
    probes: [
      [0, 2.5],
      [-1, 2.2],
      [1, 2.2],
      [-1, -2.2],
      [1, -2.2],
    ],
  },
} as const
const CAR_CELL = CELL * 0.8
/** Blocks that a wheel climbs. */
const CLIMB = 6
/** Beside the road the car is slow. */
const SAND = 0.5
/** Meters where the boat can find the beach, and the car the water. */
const SHORE = 15
/** Seconds of the change from boat to car. */
const CHANGE = 0.9
/** Meters between the visitor's boat and another one. */
const BUMP = 6
/** With this many seconds of trying inside this many meters, it is stuck. */
const STUCK = { seconds: 3, meters: 2.5 }
const PUSHED = { speed: 40, seconds: 0.9 }
/** Meters in one second: a car that hits a wall with this speed explodes. Smaller hits add up. */
const CRASH = 11
/** Meters. A car that comes back this near to the start gate stands this far before it. */
const GATE = { near: 45, before: 16 }
/** Seconds of a crash: the car is back on the track, and it is whole again. */
const WRECK = { back: 1.7, whole: 2.6 }
/** Seconds that the boat needs to come to the land. A boat faster than `most` jumps back. After a start it does not come back at once. */
const DOCK = { seconds: 1.6, most: 13, reach: 8, rest: 5 }
/** Seconds that a boat falls in the funnel, and that it flies out. Turns on the way down, and meters of the flight. */
const SINK = { seconds: 3, fly: 1.7, turns: 2.6, high: 14 }
/** Meters in one second at which the visitor can ask for the land. */
const CALM = 12
/** The gangway: the length of one piece in meters, and the most pieces. Its blocks are as small as the ones of the walker. */
const [PIECE, PIECES] = [BLOCK * 5, 15]
const FOAM = ['#ffffff', '#c3f3fa', '#7fe3f2']
const SPARKS = ['#ffc21a', '#ff6b3d', '#ffffff']
const DUST = ['#ffcb7a', '#ffdf94']
const CUBES = ['#7ff6ff', '#ffffff', '#f0383e']

type Kind = keyof typeof KINDS
type Drive = { throttle: number; steer: number; boost: boolean }
/** Another boat. A hit gives it a push, in meters in one second. */
export type Other = { x: number; z: number; push: { x: number; z: number } }
type VehicleOptions = {
  world: World
  scene: Scene
  puffs: Puffs
  track: Track
  others: Other[]
  still: boolean
  onHit: (force: number) => void
}
export type Vehicle = ReturnType<typeof createVehicle>

/** One thing with two shapes: a boat on the sea, and a Tesla on the race island. It changes on the beach. */
export function createVehicle({ world, scene, puffs, track, others, still, onHit }: VehicleOptions) {
  const {
    race,
    mooring,
    parking,
    track: { lane, pads },
  } = world.plan
  const looks = { boat: newLook(), car: newLook() }
  const set = { boat: scene.flock('boat', 1, looks.boat), car: scene.flock('car', 1, looks.car) }
  const setGangway = scene.flock('gangway', PIECES)

  for (let i = 0; i < PIECES; i++) {
    setGangway({ x: 0, y: 0, z: 0, cell: 0 }, i)
  }

  const at = { x: 0, y: 0, z: 0 }
  let kind: Kind = 'boat'
  let angle = 0
  let speed = 0
  /** Where it really moves: a fast car slides. */
  let slide = { x: 0, z: 0 }
  let lean = 0
  let pushed = 0
  /** The change: seconds since it began, and both ends. */
  let change: { seconds: number; from: Point; to: Point } | null = null
  let foam = 0
  /** Seconds since the car exploded, or null. `harm` goes to 1 with small hits, and gets better slowly. */
  let wreck: number | null = null
  let harm = 0
  /** The way to the land: seconds since it began, and where. */
  let docking: { seconds: number; from: { x: number; z: number; angle: number }; berth: Berth } | null = null
  let berth: Berth | null = null
  /** In the funnel: seconds since the water took the boat, and where. */
  let sunk: { seconds: number; side: number; far: number } | null = null
  /** The gangway: from 0 to 1, and where it is. */
  let bridge = 0
  let last: Berth | null = null
  /** Seconds since the boat left the land. */
  let away = 0
  /** How much the boat rocks after a hit. */
  let rock = 0
  /** Where it was the last time that it really moved. */
  let anchor = { x: 0, z: 0, seconds: 0 }

  const ahead = (far: number, side = 0, x = at.x, z = at.z, turn = angle): Point => [
    x + Math.sin(turn) * far + Math.cos(turn) * side,
    z + Math.cos(turn) * far - Math.sin(turn) * side,
  ]
  const onRaceIsland = ([x, z]: Point) => Math.hypot((x - race[0]) / race[2], (z - race[1]) / race[3]) < 1.12

  /** True when this shape has space at a point. */
  function fits(shape: Kind, x: number, z: number, turn = angle) {
    const middle = heightAt(world, x, z)

    return KINDS[shape].probes.every(([side, far]) => {
      const point = ahead(far, side, x, z, turn)

      if (shape === 'boat') {
        return canSail(world, ...point)
      }

      const height = heightAt(world, ...point)

      return middle >= 0 && height >= 0 && Math.abs(height - middle) <= CLIMB
    })
  }

  function put(shape: Kind, x: number, z: number, side: number) {
    kind = shape
    angle = side
    speed = lean = pushed = 0
    slide = { x: 0, z: 0 }
    change = docking = berth = wreck = sunk = null
    harm = 0
    anchor = { x, z, seconds: 0 }
    Object.assign(at, { x, y: shape === 'car' ? heightAt(world, x, z) * CELL : 0, z })
    looks.boat.uGone.value = Number(shape === 'car')
    looks.car.uGone.value = Number(shape === 'boat')
  }

  /** On the beach the boat becomes a car, and at the water the car becomes a boat. */
  function tryChange() {
    const next: Kind = kind === 'boat' ? 'car' : 'boat'

    if (next === 'boat' && (heightAt(world, ...ahead(3.4)) >= 0 || !canSail(world, ...ahead(6)))) {
      return false
    }

    for (let far = 3; far <= SHORE; far += 0.5) {
      const to = ahead(far)

      if ((next === 'boat' || onRaceIsland(to)) && fits(next, ...to)) {
        change = { seconds: still ? CHANGE : 0, from: [at.x, at.z], to }
        puffs.burst({ x: to[0], y: 1.5, z: to[1], colors: CUBES, count: 40, speed: 7, up: 9, size: 0.45, seconds: 1.1 })

        return true
      }
    }

    return false
  }

  function moveChange(seconds: number) {
    if (!change) {
      return
    }

    change.seconds += seconds
    const part = Math.min(1, change.seconds / CHANGE)
    const { from, to } = change
    const next: Kind = kind === 'boat' ? 'car' : 'boat'

    looks[kind].uGone.value = Math.min(1, part * 1.5)
    looks[next].uGone.value = Math.max(0, 1 - Math.max(0, part - 0.33) * 1.5)
    Object.assign(at, { x: from[0] + (to[0] - from[0]) * part, z: from[1] + (to[1] - from[1]) * part })

    if (part >= 1) {
      const keep = angle

      put(next, ...to, keep)
      speed = 9
    }
  }

  function drive(seconds: number, { throttle, steer, boost }: Drive) {
    const { push, brake, most, boost: fastest, back, steer: turns, grip } = KINDS[kind]
    const place = kind === 'car' ? trackAt(track, at.x, at.z) : null
    const off = place && place.far > lane + 0.8

    pushed = Math.max(0, pushed - seconds)

    if (place && !off && pads.some((pad) => Math.abs(place.index - pad) < 2)) {
      pushed = PUSHED.seconds
    }

    const limit = pushed ? PUSHED.speed : (boost ? fastest : most) * (off ? SAND : 1)
    const wanted = throttle > 0 ? throttle * limit : throttle * back
    const force = pushed
      ? 60
      : throttle * speed < 0
        ? brake
        : Math.abs(speed) > Math.abs(wanted)
          ? push * (throttle ? 1.6 : 0.6)
          : push

    speed += Math.max(-force * seconds, Math.min(force * seconds, (pushed ? limit : wanted) - speed))
    // It turns only while it moves, and less when it is very fast.
    const before = angle

    angle -=
      steer *
      turns *
      seconds *
      Math.min(1, Math.abs(speed) / 7) *
      Math.sign(speed) *
      (1 - Math.min(0.45, Math.abs(speed) / 80))

    if (!fits(kind, at.x, at.z)) {
      angle = before
    }

    lean += (steer * Math.min(1, speed / 20) - lean) * Math.min(1, seconds * 6)
    const hold = 1 - Math.exp(-grip * seconds)

    slide.x += (Math.sin(angle) * speed - slide.x) * hold
    slide.z += (Math.cos(angle) * speed - slide.z) * hold
    const [flowX, flowZ] = kind === 'boat' ? currentAt(world, [at.x, at.z]) : [0, 0]
    const [x, z] = [at.x + (slide.x + flowX) * seconds, at.z + (slide.z + flowZ) * seconds]
    const other =
      kind === 'boat' &&
      others.find(
        (boat) =>
          Math.hypot(boat.x - x, boat.z - z) < BUMP &&
          Math.hypot(boat.x - x, boat.z - z) < Math.hypot(boat.x - at.x, boat.z - at.z)
      )

    if (other) {
      ram(other)
    } else if (fits(kind, x, z)) {
      Object.assign(at, { x, z })
    } else if (!(speed > 1 && tryChange()) && !(kind === 'boat' && comesIn())) {
      hit(x, z)
    }
  }

  /** The funnel takes a boat that comes too near: it turns to the middle, and the wind throws it back to calm water. */
  function moveSunk(seconds: number) {
    if (!sunk) {
      return
    }

    const [x, z, radius] = world.plan.whirl
    const calm = calmWater(world, sunk.side + SINK.turns * Math.PI * 2, (a, b, turn) => fits('boat', a, b, turn))
    const before = sunk.seconds
    const now = still ? SINK.seconds + SINK.fly : before + seconds

    sunk.seconds = now

    if (now < SINK.seconds) {
      const part = now / SINK.seconds
      const side = sunk.side + part ** 1.6 * SINK.turns * Math.PI * 2
      const far = sunk.far * (1 - part) ** 0.8 + 1

      Object.assign(at, { x: x + Math.cos(side) * far, z: z + Math.sin(side) * far })
      at.y = waterAt(world, far)
      angle = -side
      lean = -1.6 * Math.min(1, part * 3)
    } else if (calm && now < SINK.seconds + SINK.fly) {
      const part = (now - SINK.seconds) / SINK.fly
      const low = waterAt(world, 1)

      if (before < SINK.seconds) {
        puffs.burst({ x, y: low + 2, z, colors: FOAM, count: 60, speed: 9, up: 26, size: 0.6, seconds: 1.6 })
        onHit(1.4)
      }

      Object.assign(at, { x: x + (calm.at[0] - x) * part, z: z + (calm.at[1] - z) * part })
      at.y = low * (1 - part) + Math.sin(part * Math.PI) * SINK.high
      angle = calm.turn
      lean = Math.sin(part * Math.PI * 2) * 2
    } else if (calm) {
      put('boat', ...calm.at, calm.turn)
      speed = radius * 0.3
      splash(16)
    } else {
      park('boat')
    }
  }

  function splash(force: number) {
    const [x, z] = ahead(3)

    if (force > 5) {
      puffs.burst({
        x,
        y: at.y + 0.6,
        z,
        colors: kind === 'boat' ? FOAM : SPARKS,
        count: Math.min(40, Math.round(force * 2)),
        speed: 6,
        up: 4 + force * 0.3,
        size: 0.3,
      })
      onHit(Math.min(1.8, force / 14))
    }

    rock = Math.max(rock, force * 0.018)
  }

  /** Two boats push each other away. */
  function ram(other: Other) {
    const [x, z] = [other.x - at.x, other.z - at.z]
    const far = Math.max(0.1, Math.hypot(x, z))
    const force = Math.max(2, (slide.x * x + slide.z * z) / far)

    other.push.x += (x / far) * force * 0.9
    other.push.z += (z / far) * force * 0.9
    slide.x -= (x / far) * force * 1.4
    slide.z -= (z / far) * force * 1.4
    speed *= 0.35
    splash(force)
  }

  /** The bow is at the land and the boat is slow enough: it lies down beside it. */
  function comesIn() {
    return away > DOCK.rest && speed > 0 && speed < DOCK.most && !canSail(world, ...ahead(4.4)) && dock()
  }

  /** Starts to come to the land. False when there is no good place. */
  function dock() {
    const place =
      kind === 'boat' && !docking
        ? findBerth(world, [at.x, at.z], angle, (x, z, turn) => fits('boat', x, z, turn))
        : null

    if (place) {
      docking = { seconds: still ? DOCK.seconds : 0, from: { x: at.x, z: at.z, angle }, berth: place }
      speed = 0
      slide = { x: 0, z: 0 }
    }

    return place !== null
  }

  function moveDock(seconds: number) {
    if (!docking) {
      return
    }

    docking.seconds += seconds
    const { from, berth: place } = docking
    const part = Math.min(1, docking.seconds / DOCK.seconds)
    const soft = part * part * (3 - 2 * part)
    const turned = Math.atan2(Math.sin(place.angle - from.angle), Math.cos(place.angle - from.angle))

    Object.assign(at, { x: from.x + (place.at[0] - from.x) * soft, z: from.z + (place.at[1] - from.z) * soft })
    angle = from.angle + turned * soft
    lean = Math.sin(part * Math.PI) * Math.sign(turned) * -0.6

    if (Math.random() < seconds * 26) {
      const [x, z] = ahead(Math.random() * 6 - 3, Math.random() < 0.5 ? 1.7 : -1.7)

      puffs.burst({ x, y: 0.1, z, colors: FOAM, count: 1, speed: 1.6, up: 1.4, size: 0.4, seconds: 1, falls: false })
    }

    if (part >= 1) {
      berth = last = place
      docking = null
      rock = 0.12
      onHit(0.25)
      puffs.burst({ x: place.edge[0], y: 0.3, z: place.edge[1], colors: FOAM, count: 22, speed: 4, up: 5, size: 0.3 })
    }
  }

  /** Slides along a wall, or jumps back from it. A hard hit is the end of a car. */
  function hit(x: number, z: number) {
    const [slidesX, slidesZ] = [fits(kind, x, at.z), fits(kind, at.x, z)]
    const force = slidesX ? Math.abs(slide.z) : slidesZ ? Math.abs(slide.x) : Math.hypot(slide.x, slide.z)

    if (kind === 'car') {
      harm += Math.max(0, force - 4) / 14

      if (force > CRASH || harm >= 1) {
        wreck = 0
        speed = pushed = 0
        slide = { x: 0, z: 0 }

        return
      }
    }

    splash(force)

    if (slidesX) {
      at.x = x
      slide.z *= -0.3
      speed *= 0.9
    } else if (slidesZ) {
      at.z = z
      slide.x *= -0.3
      speed *= 0.9
    } else {
      speed *= -0.35
      slide = { x: slide.x * -0.35, z: slide.z * -0.35 }
    }
  }

  /** Back on the track, at the nearest point. Just after the start gate, the gate would hide the car, so the car goes before it. */
  function toTrack() {
    const { line, start } = track
    const [startX, startZ] = line[start]!
    let { index } = trackAt(track, at.x, at.z)

    if (Math.hypot(line[index]![0] - startX, line[index]![1] - startZ) < GATE.near) {
      index = start

      while (Math.hypot(line[index]![0] - startX, line[index]![1] - startZ) < GATE.before) {
        index = (index + line.length - 1) % line.length
      }
    }

    put('car', ...line[index]!, directionAt(track, index))
  }

  /** The car flies apart, and its blocks come together on the track. */
  function moveWreck(seconds: number) {
    if (wreck === null) {
      return
    }

    const before = wreck
    const now = before + seconds
    const { uGone } = looks.car

    if (before < WRECK.back) {
      const force = explode(puffs, at, before, now)

      if (force) {
        onHit(force)
      }
    }

    if (before < WRECK.back && now >= WRECK.back) {
      toTrack()
      puffs.burst({
        x: at.x,
        y: at.y + 1,
        z: at.z,
        colors: CUBES,
        count: 40,
        speed: 7,
        up: 9,
        size: 0.45,
        seconds: 1.1,
      })
    }

    wreck = now < WRECK.whole ? now : null
    uGone.value =
      now < WRECK.back ? Math.min(1, now * 4) : Math.max(0, 1 - (now - WRECK.back) / (WRECK.whole - WRECK.back))
  }

  function park(shape: Kind) {
    const [x, z, side] = shape === 'boat' ? mooring : parking

    put(shape, x, z, side)
  }

  /** A car that is stuck goes back to the track, and a boat to the pier. */
  function rescue(seconds: number, tries: boolean) {
    if (Math.hypot(at.x - anchor.x, at.z - anchor.z) > STUCK.meters || !tries) {
      anchor = { x: at.x, z: at.z, seconds: 0 }
    } else if ((anchor.seconds += seconds) > STUCK.seconds) {
      puffs.burst({
        x: at.x,
        y: at.y + 1,
        z: at.z,
        colors: CUBES,
        count: 40,
        speed: 7,
        up: 9,
        size: 0.45,
        seconds: 1.1,
      })

      if (kind === 'boat') {
        park('boat')
      } else {
        toTrack()
      }
    }
  }

  /** On the slope of the funnel the boat lies lower, and near the throat the water takes it. */
  function feelFunnel() {
    if (kind !== 'boat' || change) {
      return
    }

    const [x, z, radius] = world.plan.whirl
    const far = farFrom(world, [at.x, at.z])

    at.y = waterAt(world, far)

    if (far < radius * PULL.caught) {
      sunk = { seconds: 0, side: Math.atan2(at.z - z, at.x - x), far }
      speed = 0
      slide = { x: 0, z: 0 }
    }
  }

  function trail(seconds: number) {
    const fast = Math.abs(speed)

    foam += seconds * fast

    if (foam < 1.6 || fast < 5) {
      return
    }

    foam = 0
    const slides = Math.hypot(slide.x - Math.sin(angle) * speed, slide.z - Math.cos(angle) * speed) > 5

    for (const side of [-1, 1]) {
      const [x, z] = ahead(-2.2, side * 0.9)

      if (kind === 'boat') {
        puffs.burst({
          x,
          y: 0.1,
          z,
          colors: FOAM,
          count: 1,
          speed: 1.4,
          up: 1.4,
          size: 0.45,
          seconds: 1.2,
          falls: false,
        })
      } else if (pushed || slides) {
        puffs.burst({
          x,
          y: at.y + 0.2,
          z,
          colors: pushed ? CUBES : DUST,
          count: 1,
          speed: 1,
          up: 1.6,
          size: 0.35,
          seconds: 0.8,
          falls: false,
        })
      }
    }
  }

  function draw(time: number) {
    const [front, end] = [heightAt(world, ...ahead(1.8)), heightAt(world, ...ahead(-1.8))]

    if (kind === 'car' && !change) {
      const ground = heightAt(world, at.x, at.z) * CELL

      at.y += (Math.max(ground, at.y - 0.12) - at.y) * 0.4
    }

    const wave = still ? 0 : Math.sin(time * 1.6) * (0.07 + scene.uniforms.uRain.value * 0.22)
    const nose =
      kind === 'boat' ? -Math.max(0, speed) * 0.006 : front >= 0 && end >= 0 ? Math.atan2((end - front) * CELL, 3.6) : 0

    rock *= 0.97
    set.boat({
      x: at.x,
      y: at.y * Number(kind === 'boat') + wave,
      z: at.z,
      turn: angle,
      lean: kind === 'boat' ? nose : 0,
      roll: lean * 0.16 + wave * 0.5 + Math.sin(time * 7) * rock,
      cell: looks.boat.uGone.value < 1 ? CELL : 0,
    })
    set.car({
      x: at.x,
      y: Math.max(at.y, 0.2),
      z: at.z,
      turn: angle,
      lean: kind === 'car' ? nose : 0,
      roll: lean * -0.07,
      cell: looks.car.uGone.value < 1 ? CAR_CELL : 0,
    })

    if (last) {
      const { edge, land } = last
      const [x, z] = [land[0] - edge[0], land[1] - edge[1]]
      const down = heightAt(world, ...land) * CELL - GANGWAY
      // It ends just before the place where the visitor stands.
      const count = Math.min(PIECES, Math.max(2, Math.floor(Math.hypot(x, z) / PIECE)))
      const turn = Math.atan2(x, z)
      const lean = -Math.atan2(down, count * PIECE)

      bridge += (Number(berth !== null) - bridge) * (still ? 1 : 0.12)

      // The pieces come out of the boat, one after the other.
      for (let i = 0; i < PIECES; i++) {
        const far = i * PIECE

        setGangway(
          {
            x: edge[0] + Math.sin(turn) * far,
            y: GANGWAY + (down * i) / count,
            z: edge[1] + Math.cos(turn) * far,
            turn,
            lean,
            cell: i < count && i < bridge * count - 0.05 ? BLOCK : 0,
          },
          i
        )
      }
    }
  }

  return {
    at,
    looks,
    get kind() {
      return kind
    },
    get angle() {
      return angle
    },
    get speed() {
      return speed
    },
    get changes() {
      return change !== null
    },
    /** Goes back to the pier, or to the garage of the race island. */
    park,
    /** Waits at a point: the start of a race. */
    hold(x: number, z: number, side: number) {
      Object.assign(at, { x: at.x + (x - at.x) * 0.12, z: at.z + (z - at.z) * 0.12 })
      angle += Math.atan2(Math.sin(side - angle), Math.cos(side - angle)) * 0.15
      speed = 0
      slide = { x: 0, z: 0 }
    },
    /** True while it moves by itself: a change, a crash, the way to the land, or the funnel. */
    get busy() {
      return change !== null || wreck !== null || docking !== null || sunk !== null
    },
    /** Where the boat lies at the land. */
    get berth() {
      return berth
    },
    dock,
    /** Leaves the land. */
    cast() {
      berth = null
      away = 0
    },
    /** True when the boat is slow and near low land. */
    canDock: () => kind === 'boat' && Math.abs(speed) < CALM && landNear(world, [at.x, at.z], DOCK.reach) !== null,
    /** Where a driver can stand beside the car, or null. */
    exit: (): Point | null => (kind === 'car' ? nearestFree(world, ...ahead(0, 2.6), 4) : null),
    /** Moves for one frame. Without a driver it stops. */
    update(seconds: number, time: number, order: Drive | null) {
      away += seconds
      harm = Math.max(0, harm - seconds * 0.06)

      if (kind === 'car' && harm > 0.4 && wreck === null && Math.random() < seconds * 14 * harm) {
        smoke(puffs, { x: ahead(1.6)[0], y: at.y + 1, z: ahead(1.6)[1] }, 0.6)
      }

      if (change) {
        moveChange(seconds)
      } else if (docking) {
        moveDock(seconds)
      } else if (wreck !== null) {
        moveWreck(seconds)
      } else if (sunk) {
        moveSunk(seconds)
      } else if (!berth && (order || Math.abs(speed) > 0.1)) {
        drive(seconds, order ?? { throttle: 0, steer: 0, boost: false })
        trail(seconds)
        rescue(seconds, order !== null && order.throttle !== 0)
        feelFunnel()
      }

      draw(time)
    },
  }
}
