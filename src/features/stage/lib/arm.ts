import * as THREE from 'three'
import { between, DISTANCE, FRONT } from '@/features/stage/lib/config'
import { createProps } from '@/features/stage/lib/props'
import type { Space } from '@/features/stage/lib/space'
import type { Guest, Visitors } from '@/features/stage/lib/visitors'

/** A loose cube: a shot, fire, smoke, a part of the drone or a seed. */
type Bit = {
  place: THREE.Vector3
  speed: THREE.Vector3
  color: THREE.Color
  size: number
  age: number
  life: number
  weight: number
  grow: number
  spin: number
}

const BITS = 90
/** Depth of the rifle and of the open hand. The camera is at DISTANCE. */
const NEAR = 14.4
const REACH = 9.5
/** Places on the hand for the birds, from the middle of the palm. */
const SEATS = [
  [-0.62, 0.12],
  [0.62, 0.05],
  [-0.42, -0.72],
  [0.5, -0.7],
  [0.04, -1],
] as const
/** Colors above 1 stay bright in the shade. */
const FIRE = ['#ffd23f', '#ff8f3f', '#ff4f3f', '#fff6d0'].map((hex) => new THREE.Color(hex).multiplyScalar(2.4))
const SMOKE = ['#5b6785', '#7f8aa6', '#a9b2c8'].map((hex) => new THREE.Color(hex))
const SHELL = ['#f7fbff', '#1d2f52', '#ffb01f', '#2df3ff'].map((hex) => new THREE.Color(hex))
const CRUMBS = ['#ffc21a', '#d98a2b', '#fff0c2'].map((hex) => new THREE.Color(hex))
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!

/** The arm of the visitor. It comes from below, in front of the text, and shoots the drone or feeds the birds. */
export function createArm(scene: THREE.Scene, space: Space, visitors: Visitors) {
  const { view, freeSide } = space
  const box = new THREE.BoxGeometry(1, 1, 1)
  const material = new THREE.MeshStandardMaterial({ roughness: 0.55 })
  const { rifle, palm, heap, forearm } = createProps(box, material)
  const gun = new THREE.Group().add(rifle)
  const hand = new THREE.Group().add(palm, heap)
  const loose = new THREE.InstancedMesh(box, material, BITS)
  const bits: Bit[] = []
  const dummy = new THREE.Object3D()
  const sight = new THREE.Object3D()
  const spot = new THREE.Vector3()
  const way = new THREE.Vector3()
  const seeds = heap.count
  /** What the arm does now. */
  let act: 'shoot' | 'feed' | null = null
  let target: Guest | null = null
  let birds: Guest[] = []
  /** The place across the window, as a share of its width. */
  let aside = 0
  /** 0 when the arm is below the window, 1 when it is up. */
  let lift = 0
  let leaves = false
  let time = 0
  let trigger = 0
  let kick = 0
  let eaten = 0

  gun.visible = hand.visible = false
  loose.count = 0
  loose.frustumCulled = false
  loose.setColorAt(0, FIRE[0]!)
  scene.add(gun, hand, loose)
  ;[rifle, palm, heap, forearm, loose].forEach((mesh) => mesh.layers.set(FRONT))

  function throwBit(
    from: THREE.Vector3,
    speed: THREE.Vector3,
    colors: readonly THREE.Color[],
    bit: Pick<Bit, 'size' | 'life'> & Partial<Bit>
  ) {
    if (bits.length < BITS) {
      bits.push({
        place: from.clone(),
        speed: speed.clone(),
        color: pick(colors),
        age: 0,
        weight: 0,
        grow: 0,
        spin: between(-9, 9),
        ...bit,
      })
    }
  }

  /** A random direction. */
  const anywhere = (push: number, up = 0) => {
    way.set(between(-1, 1), between(-1, 1), between(-1, 1)).normalize().multiplyScalar(push).y += up

    return way
  }

  function explode({ position, size }: Guest) {
    for (let i = 0; i < 24; i++) {
      throwBit(position, anywhere(between(1.5, 7)), FIRE, { size: size * between(0.25, 0.6), life: between(0.25, 0.6) })
    }

    for (let i = 0; i < 26; i++) {
      throwBit(position, anywhere(between(3, 9), 3), SHELL, {
        size: size * between(0.14, 0.4),
        life: between(1, 1.8),
        weight: 17,
      })
    }

    for (let i = 0; i < 14; i++) {
      throwBit(position, anywhere(between(0.4, 2)), SMOKE, {
        size: size * between(0.3, 0.6),
        life: between(0.8, 1.5),
        weight: -1.6,
        grow: 0.8,
        spin: between(-2, 2),
      })
    }
  }

  function fire(drone: Guest) {
    gun.updateMatrixWorld()
    const muzzle = rifle.localToWorld(spot.set(0, 0.1, 2))

    for (let i = 0; i < 9; i++) {
      throwBit(muzzle, anywhere(between(0.4, 2.2)), FIRE, { size: between(0.08, 0.22), life: between(0.08, 0.18) })
    }

    // The shot is a short row of bright cubes.
    const pace = 90
    const far = way.copy(drone.position).sub(muzzle).length()

    way.multiplyScalar(pace / far)

    for (let i = 0; i < 5; i++) {
      throwBit(muzzle.addScaledVector(way, 0.35 / pace), way, FIRE, { size: 0.13, life: far / pace, spin: 0 })
    }

    visitors.remove(drone)
    explode(drone)
    kick = 1
  }

  /** The drone sees the rifle: it stops and shakes, away from the edges, so the visitor sees the whole explosion. */
  const freeze = (guest: Guest, delta: number) => {
    const { x, y } = guest.position

    way.set(
      THREE.MathUtils.clamp(x, -0.34 * view.w, 0.34 * view.w) - x,
      THREE.MathUtils.clamp(y, -0.2 * view.h, 0.27 * view.h) - y,
      0
    )
    guest.speed.lerp(way.multiplyScalar(4), 1 - Math.exp(-5 * delta))
    guest.speed.x += Math.sin(guest.age * 38) * delta * 26
  }

  /** A bird flies to its place on the hand, eats, and leaves the window. */
  function invite(bird: Guest, seat: number) {
    const [x, z] = SEATS[seat]!
    const meal = between(2, 3.2)
    const exit = new THREE.Vector3(Math.sign(x) * between(7, 10), between(4, 7), -between(1, 3))
    let eats = 0

    bird.task = (guest, delta) => {
      if (eats > meal) {
        guest.perch = null
        guest.speed.lerp(exit, 1 - Math.exp(-3 * delta))

        return
      }

      hand.localToWorld(way.set(x, 0.3, z)).y += guest.size * 0.2
      const far = way.sub(guest.position).length()

      if (!guest.perch && (far > 0.14 || lift < 0.9)) {
        guest.speed.lerp(way.multiplyScalar(4).clampLength(0, 11), 1 - Math.exp(-7 * delta))

        return
      }

      // On the hand it moves with the hand, and looks at the seeds.
      guest.position.add(way)
      guest.speed.set(0, 0, 0)
      eats += delta
      eaten += delta / (meal * birds.length)
      const peck = Math.max(0, Math.sin(eats * 11 + seat * 2))

      guest.perch = { yaw: Math.atan2(z, -x), bow: peck * 0.55 }

      if (peck > 0.9 && Math.random() < delta * 14) {
        throwBit(hand.localToWorld(spot.set(x * 0.3, 0.32, z * 0.3)), anywhere(between(0.5, 1.4), 1.6), CRUMBS, {
          size: 0.07,
          life: 0.7,
          weight: 9,
        })
      }
    }
  }

  function start(next: 'shoot' | 'feed') {
    act = next
    time = kick = eaten = 0
    leaves = false

    if (next === 'shoot') {
      aside = view.tall ? 0.14 : (freeSide() || 1) * 0.27
      gun.add(forearm)
      forearm.position.set(-0.08, -0.2, 0)
      forearm.rotation.set(0.7, 0, -0.75)
      gun.rotation.set(-0.9, Math.PI, 0)
    } else {
      aside = view.tall ? 0 : (freeSide() || 1) * 0.27
      hand.add(forearm)
      forearm.position.set(0, -0.02, 0.66)
      forearm.rotation.set(-1.05, 0, 0)
    }
  }

  /** Puts a group at a place of the window. `x` and `y` are shares of it, from the middle of the lower edge. */
  const put = (group: THREE.Group, x: number, y: number, z: number) => {
    const near = (DISTANCE - z) / DISTANCE

    group.position.set(x * view.w * near, (y - 0.5 - view.below / view.height) * view.h * near, z)
    group.scale.setScalar(view.tall ? 0.62 : 1)
  }

  function aim(delta: number) {
    put(gun, aside, (view.tall ? 0.15 : 0.24) - (1 - lift) * 0.62, NEAR)

    if (target) {
      sight.position.copy(gun.position)
      sight.lookAt(target.position)
      gun.quaternion.slerp(sight.quaternion, 1 - Math.exp(-9 * delta))

      if (time > trigger) {
        fire(target)
        target = null
      }
    }

    kick *= Math.exp(-7 * delta)
    rifle.position.z = -kick * 0.35
    rifle.rotation.x = -kick * 0.22
    leaves ||= time > trigger + 0.9
  }

  function offer() {
    put(hand, aside, (view.tall ? 0.12 : 0.24) - (1 - lift) * 0.8 + Math.sin(time * 1.9) * 0.006, REACH)
    hand.rotation.set(0.5, Math.sin(time * 0.8) * 0.05, Math.sin(time * 1.3) * 0.03)
    hand.updateMatrixWorld()
    heap.count = Math.ceil(seeds * Math.max(0, 1 - eaten))
    leaves ||= eaten >= 1 && !birds.some(visitors.sees)
  }

  function updateBits(delta: number) {
    for (let i = bits.length - 1; i >= 0; i--) {
      const bit = bits[i]!

      bit.age += delta

      if (bit.age > bit.life) {
        bits.splice(i, 1)
        continue
      }

      bit.speed.y -= bit.weight * delta
      bit.place.addScaledVector(bit.speed, delta)
    }

    bits.forEach(({ place, color, size, age, life, grow, spin }, i) => {
      dummy.position.copy(place)
      dummy.rotation.set(age * spin, age * spin * 0.7, 0)
      dummy.scale.setScalar(size * (1 + age * grow) * Math.min(1, (1 - age / life) * 3))
      dummy.updateMatrix()
      loose.setMatrixAt(i, dummy.matrix)
      loose.setColorAt(i, color)
    })
    loose.count = bits.length
    loose.instanceMatrix.needsUpdate = loose.instanceColor!.needsUpdate = true
  }

  return {
    get busy() {
      return act !== null
    },
    /** True while something of this scene is in the window. */
    get shows() {
      return act !== null || bits.length > 0
    },
    /** Answers a click on a guest. */
    answer(guest: Guest) {
      visitors.front(true)

      if (guest.kind === 'drone') {
        start('shoot')
        target = guest
        trigger = between(0.75, 1.05)
        guest.task = freeze
      } else {
        start('feed')
        birds = visitors.flock(guest, SEATS.length)
        birds.forEach(invite)
      }
    },
    update(delta: number) {
      updateBits(delta)

      if (act) {
        time += delta
        lift += (Number(!leaves) - lift) * (1 - Math.exp(-(leaves ? 5 : 7) * delta))

        if (act === 'shoot') {
          aim(delta)
        } else {
          offer()
        }

        if (leaves && lift < 0.02) {
          act = null
          lift = 0
          birds = []
          visitors.front(false)
        }
      }

      gun.visible = act === 'shoot'
      hand.visible = act === 'feed'
    },
    dispose() {
      for (const item of [box, material, rifle, palm, heap, forearm, loose]) {
        item.dispose()
      }
    },
  }
}

export type Arm = ReturnType<typeof createArm>
