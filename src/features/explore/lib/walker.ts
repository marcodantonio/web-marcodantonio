import * as THREE from 'three'
import { BELLY, BLOCK, createFigure } from '@/features/explore/lib/figure'
import type { Puffs } from '@/features/explore/lib/puffs'
import { newLook, type Scene } from '@/features/explore/lib/scene'
import {
  canStep,
  CELL,
  COLUMN,
  fallFrom,
  findWay,
  heightAt,
  nearestFree,
  slopeAt,
  type Point,
  type Spot,
  type World,
} from '@/features/explore/lib/world'

/** Meters in one second: on a walk, on a run and on the board. */
const [PACE, RUN, FAST] = [9, 16, 24]
/** Seconds of running before the board comes. */
const WARM = 1.4
/** The most seconds that a trip takes. */
const LONGEST = 7
/** On a trip faster than this, the walker takes the board. */
const RIDE = 15
const [LEAP, GRAVITY] = [8.5, 24]
/** Meters in one second: how fast he slides down where it is too steep to stand, and the landing that makes dust. */
const [SLIP, HARD] = [6, 6]
/** Meters: a lower ground than this is a fall, not a step. */
const LOOSE = 0.3
const DUST = ['#ffdf94', '#f0c987', '#ffffff']
/** One step of the way is short, so nobody runs through a wall. */
const STRIDE = 0.35
/** At a wall he tries these turns, the small ones first. */
const SLIDES = [0, 0.5, -0.5, 1, -1, 1.4, -1.4]
/** The board tries these turns around a thing, looks this many seconds ahead, and turns this fast (radians in one second). */
const DODGES = [0, 0.18, -0.18, 0.36, -0.36, 0.6, -0.6, 0.9, -0.9, 1.25, -1.25]
const [FORESIGHT, CARVE] = [0.34, 4.6]
/** The board comes only with this much space ahead, in meters. */
const SPACE = 5
/** Half the width of a rider, the height of the board above the ground, and of its deck above its middle, in meters. */
const [GIRTH, HOVER, DECK] = [0.55, 0.38, 0.27]
/** Meters of one block of the board. */
const PLANK = 0.09
/** How far the rider turns to the side. */
const STANCE = 1.2
const GLOW = ['#7ff6ff', '#ffffff', '#4fd8f5']

const nearTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
type WalkerOptions = { world: World; scene: Scene; puffs: Puffs; still: boolean }

export type Walker = ReturnType<typeof createWalker>

/** The small Marco: he walks along a way or where the keys say, runs, jumps, and rides a board on a long trip. */
export function createWalker({ world, scene, puffs, still }: WalkerOptions) {
  const at = { x: 0, y: 0, z: 0 }
  const look = newLook()
  const setFigure = createFigure(scene, look)
  const setBoard = scene.flock('board', 1, look)
  let way: Point[] = []
  let pace = PACE
  /** Where he should look, and where he looks now. */
  let turn = 0
  let facing = 0
  let stride = 0
  /** From 0 to 1: how much he walks, and how much he rides. */
  let moving = 0
  let ride = 0
  /** Seconds that he runs. */
  let warm = 0
  let hop = { up: 0, speed: 0 }
  /** Over an edge: where he lands, and how fast he falls. */
  let landing: Point | null = null
  let falling = 0
  /** Meters in one second, on the board and on a trip. */
  let speed = 0
  /** How much the board leans into a turn, and how much its nose goes up. */
  let bank = 0
  let tilt = 0
  let rode = false
  let trail = 0
  /** From 0 to 1: how much he waves, and if he should. */
  let waving = 0
  let waves = false
  const [board, body, part] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]
  const [feet, spot] = [new THREE.Vector3(), new THREE.Vector3()]
  const euler = new THREE.Euler()

  const groundOf = (x: number, z: number) => Math.max(0, heightAt(world, x, z)) * CELL

  /** One step to a point. False when something is in the way. */
  function step(x: number, z: number) {
    const free = canStep(world, [at.x, at.z], [x, z])

    if (free) {
      Object.assign(at, { x, z })
    }

    return free
  }

  /** Walks in a direction and slides along a wall. Returns the meters. */
  function push(angle: number, length: number) {
    let moved = 0

    way = []
    turn = angle

    for (let left = length; left > 0 && !landing; left -= STRIDE) {
      const part = Math.min(left, STRIDE)

      if (!canStep(world, [at.x, at.z], [at.x + Math.sin(angle) * part, at.z + Math.cos(angle) * part])) {
        landing = fallFrom(world, [at.x, at.z], angle)

        if (landing) {
          break
        }
      }

      moved += SLIDES.some((side) =>
        step(
          at.x + Math.sin(angle + side) * part * Math.cos(side),
          at.z + Math.cos(angle + side) * part * Math.cos(side)
        )
      )
        ? part
        : 0
    }

    return moved
  }

  /** Over an edge he goes on to the place where he lands, and no key changes that. Returns the meters. */
  function drop(length: number) {
    if (!landing) {
      return 0
    }

    const [x, z] = [landing[0] - at.x, landing[1] - at.z]
    const far = Math.hypot(x, z)
    const part = Math.min(1, length / Math.max(far, 0.001))

    way = []
    at.x += x * part
    at.z += z * part

    if (part >= 1) {
      landing = null
    }

    return far * part
  }

  /** The ground carries him up at once. Down he falls, faster and faster. */
  function settle(ground: number, seconds: number, soft: number) {
    if (at.y - ground <= LOOSE && !falling) {
      at.y += (ground - at.y) * Math.min(1, seconds * soft)

      return
    }

    falling += GRAVITY * seconds
    at.y = Math.max(ground, at.y - falling * seconds)

    if (at.y <= ground) {
      if (falling > HARD) {
        puffs.burst({
          x: at.x,
          y: at.y + 0.1,
          z: at.z,
          colors: DUST,
          count: Math.round(falling * 1.6),
          speed: 3.5,
          up: 2,
          size: 0.2,
          seconds: 0.6,
        })
      }

      falling = 0
    }
  }

  /** Walks along the way. Returns the meters. */
  function follow(length: number, home: number) {
    let left = length

    while (way.length && left > 0) {
      const [x, z] = way[0]!
      const far = Math.hypot(x - at.x, z - at.z)
      const part = Math.min(1, left / Math.max(far, 0.001))

      if (far > 0.01) {
        // On the board he looks farther ahead, so the corners of the way get round.
        const [lookX, lookZ] = way[Math.min(way.length - 1, Math.round(ride * 5))]!

        turn = Math.atan2(lookX - at.x, lookZ - at.z)
      }

      at.x += (x - at.x) * part
      at.z += (z - at.z) * part
      left -= far * part

      if (part >= 1) {
        way.shift()

        // At the end the walker looks at the visitor.
        if (!way.length) {
          turn = home
        }
      }
    }

    return length - left
  }

  /** Free meters in a direction, with space at both sides. */
  function clear(angle: number, reach: number) {
    const [aheadX, aheadZ] = [Math.sin(angle), Math.cos(angle)]
    let from: Point = [at.x, at.z]

    for (let far = COLUMN; far <= reach; far += COLUMN) {
      const to: Point = [at.x + aheadX * far, at.z + aheadZ * far]

      if (
        !canStep(world, from, to) ||
        [GIRTH, -GIRTH].some((side) => heightAt(world, to[0] + aheadZ * side, to[1] - aheadX * side) < 0)
      ) {
        return far - COLUMN
      }

      from = to
    }

    return reach
  }

  /** The board looks ahead, steers around things, and brakes when there is no way. Returns the meters. */
  function glide(wanted: number, seconds: number) {
    const reach = 2 + speed * FORESIGHT
    let [best, most] = [wanted, 0]

    for (const side of DODGES) {
      const room = clear(wanted + side, reach) * (1 - Math.abs(side) * 0.12)

      if (room > most + 0.5) {
        ;[best, most] = [wanted + side, room]
      }
    }

    turn += Math.max(-CARVE * seconds, Math.min(CARVE * seconds, nearTurn(best - turn)))
    const room = clear(turn, reach)

    speed += (Math.min(FAST, PACE * 0.6 + room * 2.6) - speed) * Math.min(1, seconds * (room < reach ? 9 : 2.5))
    let moved = 0

    for (let left = Math.min(speed * seconds, room); left > 0; left -= STRIDE) {
      const part = Math.min(left, STRIDE)

      moved += step(at.x + Math.sin(turn) * part, at.z + Math.cos(turn) * part) ? part : 0
    }

    // No way: he takes the board under his arm and walks.
    if (room < 0.8) {
      warm = 0
    }

    return moved
  }

  /** Puts all his blocks in place. `tumble` turns him around his belly. */
  function pose(seconds: number, time: number, tumble = 0) {
    const before = facing

    facing += nearTurn(turn - facing) * Math.min(1, seconds * (ride > 0.5 ? 9 : 14))
    const lean = seconds ? Math.max(-0.5, Math.min(0.5, ((before - facing) / seconds) * 0.16)) : 0

    bank += (lean * ride - bank) * Math.min(1, seconds * 7)
    const walk = moving * (1 - ride)
    const air = Math.min(1, Math.max(hop.up * 2, falling / HARD))
    const swing = (Math.sin(stride) * 0.8 * walk * (1 - air) + air * 0.6) * (1 - ride)
    const sway = still ? 0 : Math.sin(time * 2.6) * 0.07 * ride
    const y = at.y + hop.up + ride * (HOVER + Math.sin(time * 5) * 0.05)

    // The board: its nose goes up when it gets faster and on a slope. In a jump it turns once around itself.
    board.setFromEuler(euler.set(-tilt * ride - air * ride * 0.25, facing, bank, 'YXZ'))
    const flip = hop.up && ride > 0.5 ? ((LEAP - hop.speed) / (LEAP * 2)) * Math.PI * 2 : 0

    part.setFromEuler(euler.set(0, 0, flip)).premultiply(board)
    euler.setFromQuaternion(part, 'YXZ')
    setBoard({
      x: at.x,
      y,
      z: at.z,
      turn: euler.y,
      lean: euler.x,
      roll: euler.z,
      cell: ride > 0.05 ? PLANK * Math.min(1, ride * 1.4) : 0,
    })

    // The body stands on the board with one shoulder ahead, low, and leans into the turn.
    body
      .setFromEuler(euler.set(tumble + (0.2 + Math.abs(bank) * 0.5) * ride, STANCE * ride, 0, 'YXZ'))
      .premultiply(board)
    feet
      .set(0, DECK * ride, 0)
      .applyQuaternion(board)
      .add(spot.set(at.x, y + Math.abs(Math.cos(stride)) * 0.1 * walk - 0.08 * ride, at.z))

    if (tumble) {
      feet.y += BELLY * BLOCK
      feet.sub(spot.set(0, BELLY * BLOCK, 0).applyQuaternion(body))
    }

    waving += (Number(waves) - waving) * (still ? 1 : Math.min(1, seconds * 8))
    setFigure(feet, body, {
      swing,
      legs: 0.42 * ride,
      lift: still || tumble ? 0 : Math.sin(time * 2.2) * 0.02,
      waves: waving,
      time,
      armL: (1.05 + bank * 1.1 + sway) * ride + air * ride * 0.4,
      armR: (1.05 - bank * 1.1 - sway) * ride + air * ride * 0.4,
    })
    scene.shade.position.set(at.x, groundOf(...(landing ?? [at.x, at.z])) + 0.04, at.z)
  }

  /** A burst when the board comes, and light behind it. */
  function shine(moved: number) {
    const on = ride > 0.4

    if (on !== rode) {
      rode = on
      puffs.burst({
        x: at.x,
        y: at.y + 0.3,
        z: at.z,
        colors: GLOW,
        count: 18,
        speed: 5,
        up: 2.5,
        size: 0.22,
        seconds: 0.6,
        falls: false,
      })
    }

    trail += on ? moved : 0

    if (trail > 0.7) {
      trail = 0
      puffs.burst({
        x: at.x - Math.sin(facing) * 1.2,
        y: at.y + hop.up + HOVER - 0.1,
        z: at.z - Math.cos(facing) * 1.2,
        colors: GLOW,
        count: 1,
        speed: 0.6,
        up: 0.5,
        size: 0.24,
        seconds: 0.7,
        falls: false,
      })
    }
  }

  /** Stands at the free point nearest to a point. */
  function put(x: number, z: number, side = turn) {
    const [freeX, freeZ] = nearestFree(world, x, z, 12) ?? [x, z]

    way = []
    landing = null
    falling = 0
    Object.assign(at, { x: freeX, y: groundOf(freeX, freeZ), z: freeZ })
    turn = facing = side
  }

  put(...world.plan.places.welcome.stand, 0)

  return {
    at,
    look,
    put,
    get facing() {
      return facing
    },
    get waves() {
      return waves
    },
    set waves(on: boolean) {
      waves = on
    },
    get ride() {
      return ride
    },
    get onWay() {
      return way.length > 0
    },
    /** Blocks above the ground. */
    get hops() {
      return hop.up > 0
    },
    /** Starts a trip. Without motion, the trip ends at once. */
    walkTo(to: Point) {
      way = findWay(world, [at.x, at.z], to)
      pace = Math.max(PACE, (way.length * COLUMN * 1.15) / LONGEST)
      const end = way.at(-1)

      if (still && end) {
        put(...end)
      }
    },
    jump() {
      if (!hop.up) {
        hop = { up: 0.01, speed: LEAP }
      }
    },
    /** Moves for one frame. `angle` is the direction of the keys, `home` the side of the visitor. Returns the meters. */
    update(seconds: number, time: number, angle: number | null, runs: boolean, home: number) {
      warm = angle !== null && runs ? warm + seconds : 0

      if (angle !== null && warm > WARM && ride < 0.1 && clear(angle, SPACE) < SPACE) {
        warm = WARM
      }

      const slope = way.length || landing ? null : slopeAt(world, at.x, at.z)
      const glides = angle !== null && warm > WARM && !landing
      let moved: number

      if (landing) {
        moved = drop(Math.max(speed, PACE * 0.7) * seconds)
      } else if (slope !== null) {
        // Too steep to stand: down he goes.
        speed = SLIP
        moved = push(slope, SLIP * seconds)

        // In a hollow there is no way down, so he climbs out.
        if (!moved && angle !== null) {
          moved = push(angle, SLIP * seconds)
        }
      } else if (glides) {
        way = []
        speed = Math.max(speed, RUN * 0.8)
        moved = glide(angle, seconds)
      } else if (angle !== null) {
        speed = runs ? RUN : PACE
        moved = push(angle, speed * seconds)
      } else {
        // A fast trip starts and ends softly.
        speed += (Math.min(pace, PACE + way.length * COLUMN) - speed) * Math.min(1, seconds * 5)
        moved = follow(speed * seconds, home)
      }

      if (hop.up) {
        hop.speed -= GRAVITY * seconds
        hop.up = Math.max(0, hop.up + hop.speed * seconds)
      }

      const wasHigh = at.y
      // The nose of the board must not go into a step.
      const nose =
        ride > 0.3 ? heightAt(world, at.x + Math.sin(facing) * 1.1, at.z + Math.cos(facing) * 1.1) * CELL : -1
      const ground = groundOf(...(landing ?? [at.x, at.z]))

      settle(Math.max(ground, Math.min(nose, ground + 0.8)), seconds, ride > 0.3 ? 12 : 18)
      tilt +=
        (Math.max(-0.4, Math.min(0.4, moved ? (at.y - wasHigh) / moved : 0)) + (moved ? 0.07 : 0) - tilt) *
        Math.min(1, seconds * 8)
      ride += (Number((glides && warm > WARM) || (way.length > 0 && pace > RIDE)) - ride) * Math.min(1, seconds * 7)
      moving += (Number(moved > 0) - moving) * Math.min(1, seconds * 12)
      stride += moved * 1.7
      pose(seconds, time)
      shine(moved)

      return moved
    },
    /** Walks on something that is not the ground: the way between the boat and the land. */
    cross(seconds: number, time: number, [x, y, z]: Spot) {
      const far = Math.hypot(x - at.x, z - at.z)

      if (far > 0.001) {
        turn = Math.atan2(x - at.x, z - at.z)
      }

      Object.assign(at, { x, y, z })
      way = []
      landing = null
      falling = 0
      moving = 1
      stride += far * 1.7
      pose(seconds, time)
    },
    /** Flies or sits: somebody else moves him. */
    carry(seconds: number, time: number, x: number, y: number, z: number, side: number, tumble = 0) {
      Object.assign(at, { x, y, z })
      Object.assign(hop, { up: 0 })
      turn = facing = side
      way = []
      landing = null
      ride = moving = speed = falling = 0
      pose(seconds, time, tumble)
    },
  }
}
