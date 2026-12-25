import * as THREE from 'three'
import { FRONT } from '@/features/stage/lib/config'

export type Guest = {
  kind: 'parrot' | 'drone' | 'plane'
  position: THREE.Vector3
  speed: THREE.Vector3
  goal: THREE.Vector3 | null
  age: number
  stops: number
  size: number
  paint: number
  swing: number
  /** Takes the place of the habits of the guest. It sets the speed. */
  task: ((guest: Guest, delta: number) => void) | null
  /** A bird that stands: where it looks, and how low its head is. */
  perch: { yaw: number; bow: number } | null
}
/** One box of a guest: offset, size, color, and which side it flaps on. */
type Bone = [x: number, y: number, z: number, w: number, h: number, d: number, color: number, flap?: number]

const LIMIT = 12
const BONES = 9
const COLORS = ['#ff3b3b', '#12a4ff', '#ffc21a', '#26c44a', '#ff3f7f', '#1d2f52', '#f7fbff', '#2df3ff', '#ffb01f']
const between = (low: number, high: number) => low + Math.random() * (high - low)

/** Guests face the positive x direction. Color -1 is the main color of the guest, -2 its second color. */
const BODIES: Record<Guest['kind'], readonly Bone[]> = {
  parrot: [
    [0, 0, 0, 0.9, 0.42, 0.42, -1],
    [0.55, 0.2, 0, 0.42, 0.42, 0.4, -1],
    [0.84, 0.13, 0, 0.24, 0.2, 0.18, 5],
    [0.62, 0.28, 0, 0.12, 0.12, 0.44, 6],
    [0, 0.1, 0, 0.55, 0.09, 1, -2, 1],
    [0, 0.1, 0, 0.55, 0.09, 1, -2, -1],
    [-0.72, -0.05, 0, 0.75, 0.12, 0.28, -2],
  ],
  drone: [
    [0, 0, 0, 0.8, 0.32, 0.6, 6],
    [0.42, -0.08, 0, 0.16, 0.2, 0.24, 7],
    [0, 0.08, 0, 1.7, 0.09, 0.12, 5],
    [0, 0.08, 0, 0.12, 0.09, 1.7, 5],
    [0.85, 0.2, 0, 0.7, 0.05, 0.1, 8, 2],
    [-0.85, 0.2, 0, 0.7, 0.05, 0.1, 8, 2],
    [0, 0.2, 0.85, 0.7, 0.05, 0.1, 8, 2],
    [0, 0.2, -0.85, 0.7, 0.05, 0.1, 8, 2],
  ],
  plane: [
    [0, 0, 0, 1.5, 0.06, 0.16, 6],
    [-0.25, 0.08, 0, 1, 0.05, 0.62, 6, 3],
    [-0.25, 0.08, 0, 1, 0.05, 0.62, 6, -3],
    [-0.2, -0.16, 0, 0.9, 0.3, 0.05, 7],
  ],
}

/** Parrots, drones and paper planes that cross the page when they like. */
export function createVisitors(scene: THREE.Scene) {
  const box = new THREE.BoxGeometry(1, 1, 1)
  const material = new THREE.MeshStandardMaterial({ roughness: 0.5 })
  const mesh = new THREE.InstancedMesh(box, material, LIMIT * BONES)
  const colors = COLORS.map((hex) => new THREE.Color(hex))
  const guests: Guest[] = []
  const whole = new THREE.Object3D()
  const bone = new THREE.Object3D()
  const matrix = new THREE.Matrix4()
  const want = new THREE.Vector3()
  const heading = new THREE.Vector3()
  let wait = between(2, 5)
  let last = ''
  let width = 20
  let height = 12
  let lowest = 0
  /** 1 or -1 when the text takes the other half of the screen, 0 when guests may cross. */
  let free = 0
  let scale = 1

  mesh.frustumCulled = false
  mesh.castShadow = true
  mesh.setColorAt(0, colors[0]!)
  scene.add(mesh)

  const invite = (kind: Guest['kind'], x: number, y: number, z: number, vx: number, vy: number, size: number) => {
    if (guests.length < LIMIT) {
      guests.push({
        kind,
        position: new THREE.Vector3(x, y, z),
        speed: new THREE.Vector3(vx, vy, 0),
        goal: null,
        age: Math.random() * 6,
        stops: 1 + Math.floor(Math.random() * 3),
        size,
        paint: Math.floor(Math.random() * 5),
        swing: between(0.6, 1.4),
        task: null,
        perch: null,
      })
    }
  }

  /** Something new crosses the page. Never the same kind twice in a row. */
  const surprise = () => {
    const kind = (['parrot', 'flock', 'drone', 'plane'] as const).filter((name) => name !== last)[
      Math.floor(Math.random() * 3)
    ]!
    const way = free ? -free : Math.random() < 0.5 ? 1 : -1
    const y = between(lowest, 0.3) * height
    const start = -way * (width / 2 + 2)

    last = kind

    if (kind === 'drone' && guests.some((guest) => guest.kind === 'drone')) {
      return
    }

    if (kind === 'flock') {
      const many = 3 + Math.floor(Math.random() * 4)
      const pace = between(3.6, 5.5)

      for (let i = 0; i < many; i++) {
        invite(
          'parrot',
          start - way * Math.ceil(i / 2) * 1.3,
          y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.7,
          between(2.5, 4.2),
          way * pace,
          0,
          between(0.38, 0.55)
        )
      }
    } else {
      invite(
        kind,
        start,
        y,
        between(3, 4.2),
        way * (kind === 'plane' ? between(4, 6) : between(2.6, 4)),
        0,
        kind === 'drone' ? 0.65 : between(0.5, 0.75)
      )
    }
  }

  const inside = ({ position }: Guest) => Math.abs(position.x) < width / 2

  return {
    /** The first free drone or bird that passes a test. `size` is its width in world units. */
    find: (test: (position: THREE.Vector3, size: number) => boolean) =>
      guests.find(
        (guest) =>
          guest.kind !== 'plane' && !guest.task && inside(guest) && test(guest.position, guest.size * scale * 2)
      ),
    /** Guests pass in front of the text while the arm is there. */
    front(on: boolean) {
      mesh.layers.set(on ? FRONT : 0)
    },
    /** True while a guest is in the window. */
    sees: (guest: Guest) => guests.includes(guest) && inside(guest),
    remove(guest: Guest) {
      guests.splice(guests.indexOf(guest), 1)
    },
    /** A bird and the others that fly now. A lonely bird gets two friends from outside. */
    flock(bird: Guest, most: number) {
      const others = () => guests.filter((guest) => guest !== bird && guest.kind === 'parrot' && !guest.task)

      if (!others().some(inside)) {
        for (const way of [-1, 1]) {
          invite(
            'parrot',
            way * (width / 2 + 1),
            between(0, 0.3) * height,
            bird.position.z,
            -way * 4,
            0,
            between(0.4, 0.55)
          )
        }
      }

      return [bird, ...others()].slice(0, most)
    },
    /** The guest that others look at. */
    get lead() {
      return guests.find(inside)?.position
    },
    get seen() {
      return guests.flatMap((guest, i) => {
        const { kind, position, size } = guest

        return kind !== 'plane' && inside(guest) && (kind === 'drone' || i === 0)
          ? [{ name: kind, position, size: size * scale * 2.4 }]
          : []
      })
    },
    /** Birds escape from a point in all directions. */
    release(from: THREE.Vector3) {
      for (let i = 0; i < 6; i++) {
        const angle = between(0.2, 2.9)

        invite(
          'parrot',
          from.x,
          from.y,
          from.z,
          Math.cos(angle) * between(4, 7),
          Math.sin(angle) * between(3, 6),
          between(0.4, 0.6)
        )
      }
    },
    /** `side` is the half of the screen without text. 0 means that only the top is free. */
    update(delta: number, w: number, h: number, side: number, tall: boolean) {
      free = tall ? 0 : side
      scale = tall ? 0.62 : 1
      width = w
      height = h
      lowest = free ? -0.12 : 0.08

      if ((wait -= delta) < 0) {
        wait = between(3, 9)
        surprise()
      }

      let used = 0

      for (let g = guests.length - 1; g >= 0; g--) {
        const guest = guests[g]!
        const { position, speed } = guest

        guest.age += delta

        if (guest.task) {
          guest.task(guest, delta)
        } else if (guest.kind === 'drone') {
          // It flies to a few places, stops to look, then leaves.
          if (!guest.goal || (position.distanceTo(guest.goal) < 0.4 && Math.random() < delta * 1.1)) {
            const out = guest.stops-- <= 0

            guest.goal = new THREE.Vector3(
              out
                ? (free || Math.sign(speed.x || 1)) * (w / 2 + 14)
                : (free ? free * between(0.1, 0.4) : between(-0.3, 0.3)) * w,
              between(lowest, 0.28) * h,
              between(3, 4.2)
            )
          }

          want.copy(guest.goal).sub(position).clampLength(0, 4.5)
          speed.lerp(want, 1 - Math.exp(-2 * delta))
        } else if (guest.kind === 'plane') {
          // Paper planes swoop and climb.
          speed.y = Math.sin(guest.age * guest.swing * 1.7) * 2.4
        } else {
          speed.y += (Math.sin(guest.age * guest.swing * 1.3) * 1.1 - speed.y) * (1 - Math.exp(-0.9 * delta))
        }

        // Guests turn back before they reach the text.
        if (guest.kind !== 'drone' && !guest.task) {
          if (free && position.x * free < w * 0.14) {
            speed.x += free * delta * 14
          }

          if (position.y < lowest * h) {
            speed.y += delta * 9
          }
        }

        position.addScaledVector(speed, delta)

        if (Math.abs(position.x) > w / 2 + 9 || Math.abs(position.y) > h) {
          guests.splice(g, 1)
          continue
        }

        whole.position.copy(position)
        heading.copy(speed).normalize()

        if (guest.perch) {
          whole.rotation.set(0, guest.perch.yaw, -guest.perch.bow)
        } else if (guest.kind === 'drone') {
          whole.rotation.set(0, guest.age * 0.5, -speed.x * 0.06)
        } else {
          whole.rotation.set(0, speed.x > 0 ? -0.35 : Math.PI + 0.35, heading.y * 0.7)
        }

        whole.scale.setScalar(guest.size * scale)
        whole.updateMatrix()

        for (const [x, y, z, bw, bh, bd, color, flap = 0] of BODIES[guest.kind]) {
          bone.position.set(x, y, z)
          bone.rotation.set(0, 0, 0)
          bone.scale.set(bw, bh, bd)

          if (Math.abs(flap) === 1) {
            // The wings of a bird that stands hang at its sides.
            const beat = guest.perch ? -1.05 : Math.sin(guest.age * (9 + guest.swing * 4)) * 0.85

            bone.rotation.x = -beat * flap
            bone.position.set(x, y + (Math.sin(beat) * bd) / 2, (flap * Math.cos(beat) * bd) / 2)
          } else if (flap === 2) {
            bone.rotation.y = guest.age * 34
          } else if (flap) {
            bone.rotation.x = -Math.sign(flap) * 0.35
            bone.position.z = Math.sign(flap) * 0.3
          }

          bone.updateMatrix()
          mesh.setMatrixAt(used, matrix.multiplyMatrices(whole.matrix, bone.matrix))
          mesh.setColorAt(used++, colors[color === -1 ? guest.paint : color === -2 ? (guest.paint + 1) % 5 : color]!)
        }
      }

      mesh.count = used
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    },
    dispose() {
      box.dispose()
      material.dispose()
      mesh.dispose()
    },
  }
}

export type Visitors = ReturnType<typeof createVisitors>
