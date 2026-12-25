import * as THREE from 'three'
import type { Scene } from '@/features/explore/lib/scene'
import {
  CELL,
  heightAt,
  MIDDLE,
  nearestFree,
  PLACES,
  topAt,
  type Point,
  type World,
} from '@/features/explore/lib/world'

/** Meters between the camera and what it looks at. FAR shows the whole map. */
const [CLOSE, NORMAL, DISTANT, FAR] = [12, 34, 110, 700]
/** For a photo the camera can come nearer. */
const PORTRAIT = 5
/** From the clouds the camera looks almost straight down, this many times farther than for the whole map. */
const [CLOUDS, DOWN] = [2.1, 1.45]
/** The camera looks down with these angles: on the map, on a walk, behind a vehicle, and the lowest and the highest one. */
const [STEEP, WALK, CHASE, LOWEST, HIGHEST] = [0.85, 0.5, 0.3, 0.12, 1.25]
/** No ground is higher than this, in meters. */
const TOP = 60
/** Things in the air start at this height. From below, the camera does not climb over them. */
const AIR = 22
/** Radians in one second, with the keys. */
const SPIN = 2.2
/** After this many seconds without a touch, the camera goes back behind the vehicle. */
const PATIENCE = 1.6

/** What the camera follows. `chase` is the direction of a vehicle. `place` is the number of the place to show, or -1. */
export type Subject = { x: number; y: number; z: number; chase: number | null; place: number; stretch: number }
type ViewOptions = {
  world: World
  scene: Scene
  labels: HTMLElement[]
  still: boolean
  onOverview: (on: boolean) => void
}

const nearTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

/** The camera. It shows the whole map, or it follows somebody. */
export function createView({ world, scene, labels, still, onOverview }: ViewOptions) {
  const { camera, size, uniforms } = scene
  const places = PLACES.map((id) => world.plan.places[id])
  const middle = new THREE.Vector3(MIDDLE.x, 2, MIDDLE.z)
  /** What the camera looks at now, and what it should look at. */
  const target = middle.clone()
  const look = new THREE.Vector3()
  const spot = new THREE.Vector3()
  const goal = { far: NORMAL, turn: 0, tilt: WALK }
  /** Free part of the window, as a shift of its middle. */
  const shift = { x: 0, y: 0, toX: 0, toY: 0 }
  let overview = true
  let turn = 0
  let tilt = STEEP
  let shake = 0
  let untouched = 0
  /** A tall window sees less at the sides, and a list covers a part of it, so the camera steps back. */
  const wholeMap = () =>
    Math.max(FAR, 1040 / (camera.aspect * (1 - (2 * Math.abs(shift.toX)) / Math.max(size.width, 800))))
  let far = wholeMap()
  let rises = false
  let nearest = CLOSE

  function setOverview(on: boolean) {
    if (on !== overview) {
      overview = on
      onOverview(on)
    }
  }

  /** The angle that is high enough to see over the buildings behind the subject. */
  function clearTilt(wanted: number) {
    let angle = wanted
    const reach = Math.min(45, far)

    for (let away = 2; away < reach; away++) {
      const top = topAt(world, target.x + Math.sin(turn) * away, target.z + Math.cos(turn) * away)

      if (top > target.y && !(top > AIR && target.y < AIR - 4)) {
        angle = Math.max(angle, Math.atan2(top - target.y + 0.8, away))
      }
    }

    return Math.min(angle, HIGHEST)
  }

  function moveLabels(here: number) {
    places.forEach(({ look: [x, y, z] }, i) => {
      spot.set(x, y + 9, z).project(camera)
      const [left, top] = [((spot.x + 1) / 2) * size.width, ((1 - spot.y) / 2) * size.height]
      const seen =
        spot.z < 1 &&
        left > 20 &&
        left < size.width - 20 &&
        top > 70 &&
        top < size.height - 20 &&
        (overview || i !== here)

      labels[i]!.hidden = !seen
      labels[i]!.style.translate = `${left.toFixed(1)}px ${top.toFixed(1)}px`
    })
  }

  return {
    /** To the clouds: at once at the start, or slowly before the visitor leaves. */
    rise(atOnce: boolean) {
      if (atOnce) {
        far = wholeMap() * CLOUDS
        tilt = DOWN
      } else {
        rises = true
      }
    },
    /** For a photo: the camera comes near, and the labels are away. */
    setPhoto(on: boolean) {
      nearest = on ? PORTRAIT : CLOSE
      goal.far = on ? 14 : NORMAL
      goal.tilt = on ? 0.22 : WALK
    },
    /** Meters between the camera and its subject. */
    get far() {
      return far
    },
    setOverview,
    get overview() {
      return overview
    },
    get turn() {
      return turn
    },
    /** A new distance and side. */
    aim(distance = NORMAL, side = goal.turn) {
      Object.assign(goal, { far: distance, turn: side, tilt: WALK })
    },
    turnBy(angle: number, up = 0) {
      untouched = 0
      goal.turn += angle
      goal.tilt = THREE.MathUtils.clamp(goal.tilt + up, LOWEST, HIGHEST)
    },
    /** More than 1 goes away. The last step out shows the whole map, and the first step in goes to the walker. */
    zoom(by: number) {
      if (overview) {
        setOverview(by >= 1)
      } else if (by > 1 && goal.far >= DISTANT - 2) {
        setOverview(true)
      } else {
        goal.far = THREE.MathUtils.clamp(goal.far * by, nearest, DISTANT)
      }
    },
    setShift(x: number, y: number) {
      Object.assign(shift, { toX: x, toY: y })
    },
    /** A hit or a shot. */
    hit(force: number) {
      shake = still ? 0 : Math.max(shake, force)
    },
    /** Moves for one frame. `spin` holds the keys of the camera: side and up. */
    update(seconds: number, subject: Subject, spin: [number, number]) {
      const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-seconds * rate))
      const { chase, place, stretch } = subject
      const slow = ease(chase === null ? 3.4 : 7)

      untouched = spin[0] || spin[1] ? 0 : untouched + seconds
      goal.turn += spin[0] * SPIN * seconds
      goal.tilt = THREE.MathUtils.clamp(goal.tilt + spin[1] * seconds, LOWEST, HIGHEST)

      if (chase !== null && untouched > PATIENCE) {
        goal.turn = turn + nearTurn(chase + Math.PI - turn)
        goal.tilt += (CHASE - goal.tilt) * ease(2)
      }

      if (overview) {
        look.copy(middle)
      } else {
        look.set(subject.x, subject.y + 1.6, subject.z)

        // At a place the camera shows the place and the walker. From near, it stays with the walker.
        if (place >= 0) {
          spot.fromArray(places[place]!.look)
          look.lerp(spot, Math.min(0.6, (goal.far * 0.2) / look.distanceTo(spot)))
        }
      }

      target.lerp(look, slow)
      far +=
        ((overview ? wholeMap() * (rises ? CLOUDS : 1) : goal.far * Math.max(1, 1.12 / camera.aspect) * (1 + stretch)) -
          far) *
        ease(overview ? 3.4 : 2.6)
      turn += ((overview ? turn - nearTurn(turn) : goal.turn) - turn) * ease(chase === null ? 8 : 4)
      tilt += ((overview ? (rises ? DOWN : STEEP) : clearTilt(goal.tilt)) - tilt) * ease(3.4)
      shift.x += (shift.toX - shift.x) * ease(3.4)
      shift.y += (shift.toY - shift.y) * ease(3.4)
      shake *= Math.exp(-seconds * 6)
      uniforms.uMist.value.set(far + (overview ? 500 : 130), far + (overview ? 1500 : 560))
      const flat = Math.cos(tilt) * far
      const jolt = () => (Math.random() - 0.5) * shake

      camera.position.set(
        target.x + Math.sin(turn) * flat + jolt(),
        Math.max(0.6, target.y + Math.sin(tilt) * far + jolt()),
        target.z + Math.cos(turn) * flat + jolt()
      )
      camera.lookAt(target)
      camera.setViewOffset(size.width, size.height, -shift.x, -shift.y, size.width, size.height)
      camera.updateMatrixWorld()
      moveLabels(place)
    },
    /** The free point under a point of the canvas. The ray goes down in small steps until it is under the ground. */
    pick(left: number, top: number): Point | null {
      const eye = camera.position

      spot
        .set((left / size.width) * 2 - 1, 1 - (top / size.height) * 2, 0.5)
        .unproject(camera)
        .sub(eye)
        .normalize()

      if (spot.y >= 0) {
        return null
      }

      for (let away = Math.max(0, (eye.y - TOP) / -spot.y); away < 1500; away += 0.2) {
        const [x, y, z] = [eye.x + spot.x * away, eye.y + spot.y * away, eye.z + spot.z * away]
        const ground = heightAt(world, x, z) * CELL

        // A ray can pass below the flying island.
        if (y < 0.4 || (y <= ground && y > ground - 3)) {
          return nearestFree(world, x, z)
        }
      }

      return null
    },
  }
}
