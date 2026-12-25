import type { Color } from 'three'
import { blockTraits } from '@/features/stage/lib/body'
import { rowOf } from '@/features/stage/lib/config'
import { GATE, YEARS } from '@/features/stage/lib/timeline'
import { PHOTO } from '@/features/stage/lib/shapes'
import type { Space } from '@/features/stage/lib/space'
import { AGENTS } from '@/features/stage/lib/worlds'

type Three = [number, number, number]
/** One block: place, width, depth, its three axes one after the other, its color and the light that it gives off. */
export type Pose = { at: Three; wide: number; deep: number; axes: Float64Array; color: Three; glow: Three }

const DATA: Three = [0.1, 0.95, 1]
const LAVA: Three = [1, 0.22, 0.02]
const ROCK: Three = [0.2, 0.09, 0.07]
const SUN: Three = [1, 0.75, 0.15]
const { PI, abs, acos, asin, atan2, cos, exp, floor, hypot, max, min, sin, sqrt } = Math
const fract = (value: number) => value - floor(value)
const smooth = (value: number, from: number, to: number) => {
  const t = min(1, max(0, (value - from) / (to - from)))

  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export const createPose = (): Pose => ({
  at: [0, 0, 0],
  wide: 0,
  deep: 0,
  axes: new Float64Array(9),
  color: [0, 0, 0],
  glow: [0, 0, 0],
})

/** Turns the block around one of its own axes: 0 is x, 1 is y, 2 is z. */
function spin({ axes }: Pose, axis: 0 | 1 | 2, angle: number) {
  const a = ((axis + 1) % 3) * 3
  const b = ((axis + 2) % 3) * 3
  const [c, s] = [cos(angle), sin(angle)]

  for (let i = 0; i < 3; i++) {
    const [p, q] = [axes[a + i]!, axes[b + i]!]

    axes[a + i] = p * c + q * s
    axes[b + i] = q * c - p * s
  }
}

/** Puts a point that is given along the axes of the block into the scene. */
function along({ axes, at }: Pose, x: number, y: number, z: number) {
  for (let i = 0; i < 3; i++) {
    at[i] = axes[i]! * x + axes[3 + i]! * y + axes[6 + i]! * z
  }
}

function tint(color: Three, next: Readonly<Three>, share: number) {
  for (let i = 0; i < 3; i++) {
    color[i] = mix(color[i]!, next[i]!, share)
  }
}

const light = (glow: Three, color: Readonly<Three>, power: number) => {
  for (let i = 0; i < 3; i++) {
    glow[i]! += color[i]! * power
  }
}

/**
 * The simple twin of the block shader, for browsers without WebGL. It reads the same
 * shapes and the same uniforms, and leaves out the small effects.
 */
export function createPoses(space: Space) {
  const { count, side, places, paints, uniforms } = space
  const { seeds, owners, photo } = blockTraits(space)
  const list = (colors: Color[]) => colors.map(({ r, g, b }): Three => [r, g, b])
  const [chapters, toys, sunset] = [
    list(uniforms.uPaints.value),
    list(uniforms.uToys.value),
    list(uniforms.uSunset.value),
  ]
  const next = createPose()
  let time = 0

  /** Seconds since the last click on a shape. */
  const tapOf = (shape: number) => (uniforms.uTapOn.value === shape ? uniforms.uTap.value.z : 60)

  const reset = (pose: Pose, shape: number) => {
    const { x, y } = uniforms.uTurns.value[shape]!

    pose.axes.fill(0)
    pose.axes[0] = pose.axes[4] = pose.axes[8] = 1
    pose.glow.fill(0)

    if (shape) {
      spin(pose, 0, x)
      spin(pose, 1, y)
    }
  }

  const paintWith = (pose: Pose, [r, g, b]: Readonly<Three>) => {
    pose.color[0] = r
    pose.color[1] = g
    pose.color[2] = b
  }

  /** A sash of water, foam and sand that twists along its axis. A click turns day into sunset. */
  function shore(pose: Pose, i: number) {
    const { uView, uShore, uTap, uCenters } = uniforms
    const [cols, rows] = [side * 2, side / 2]
    const u = ((i % cols) + 0.5) / cols
    const v = (floor(i / cols) + 0.5) / rows - 0.5
    const angle = u * 5.4 - time * 0.32 + sin(time * 0.21 + u * 3) * 0.7
    const wide = uView.value.y * 0.5 * (0.55 + 0.45 * sin(u * PI))
    const { at } = pose

    at[0] = (u - 0.5) * uView.value.x * 1.3
    at[1] = sin(u * 4.2 + time * 0.38) * uView.value.y * 0.13 + cos(angle) * v * wide
    at[2] = sin(angle) * v * wide + cos(u * 3 - time * 0.27) * 1.6
    pose.wide = pose.deep = ((uView.value.x * 1.3) / cols) * 0.94
    const foam = -0.2 + 0.05 * sin(u * 22 - time * 1.1) + 0.03 * sin(u * 51 + time * 0.7)
    const grain = v + (seeds[i * 4 + 1]! - 0.5) * 0.07
    const band = v < foam - 0.05 ? 3 : v < foam + 0.02 ? 2 : grain < 0.06 ? 1 : grain < 0.36 ? 0 : grain < 0.43 ? 5 : 4
    const far = hypot(at[0] + uCenters.value[0]!.x - uTap.value.x, at[1] + uCenters.value[0]!.y - uTap.value.y)
    const turned = smooth(tapOf(0) * 13 - far, 0, 3.4)

    spin(pose, 0, angle - PI / 2 + turned * PI)
    paintWith(pose, chapters[band]!)
    tint(pose.color, sunset[band]!, turned > 0.5 ? uShore.value.y : uShore.value.x)
  }

  /** The bust. A click cuts it into slices that turn around. */
  function bust(pose: Pose, i: number, x: number, y: number, z: number, isPhoto: boolean) {
    if (isPhoto) {
      const cut = floor(y * 1.7)
      const slice = smooth(
        tapOf(1) - abs(cut / 1.7 - uniforms.uTap.value.y + uniforms.uCenters.value[1]!.y) * 0.15,
        0,
        1.25
      )

      spin(pose, 1, slice * PI * 2 * (cut % 2 ? -1 : 1))
      // Pillars, so the slopes of the face have no gaps.
      pose.deep *= 5
      along(pose, x, y, z - pose.wide * 2)
      // Flat faces that only touch leave thin light lines, so they overlap a little.
      pose.wide *= 1.12
      paintWith(pose, [photo[i * 3]!, photo[i * 3 + 1]!, photo[i * 3 + 2]!])
      light(pose.glow, DATA, exp(-(((y - 5 + ((time * 2.2) % 14)) * 5) ** 2)) * 0.9)
    } else {
      spin(pose, 2, time * 0.12)
      along(pose, x, y, z)
      spin(pose, 2, atan2(y, x))
    }
  }

  /** One block of a project world. Blocks of an agent travel with it. */
  function island(pose: Pose, i: number, slot: number, world: number) {
    const from = rowOf(world) * count + i
    const part = paints[from * 2 + 1]!
    const agent = uniforms.uAgents.value[(slot * AGENTS + part) * 2]!
    const state = uniforms.uAgents.value[(slot * AGENTS + part) * 2 + 1]!

    along(pose, agent.x, agent.y, agent.z)
    const [x, y, z] = pose.at

    spin(pose, 1, state.x)
    spin(pose, 2, state.z)
    along(pose, places[from * 4]! * agent.w, places[from * 4 + 1]! * agent.w, places[from * 4 + 2]! * agent.w)
    pose.at[0] += x
    pose.at[1] += y + sin(time * 0.7) * 0.12
    pose.at[2] += z
    pose.wide = pose.deep = places[from * 4 + 3]! * agent.w
    paintWith(pose, toys[paints[from * 2]!]!)
    light(pose.glow, pose.color, state.y)
  }

  /** The timeline. The gate builds each track, and what comes later is a trace. */
  function tracks(pose: Pose, i: number, x: number, y: number, z: number, kind: number) {
    const { uNow, uUnit, uLive, uHold } = uniforms
    const track = owners[i * 3]!
    const unit = uUnit.value

    if (track === GATE) {
      pose.wide = pose.deep *= mix(1.1, 1.7, uHold.value)
      light(pose.glow, DATA, 1 - uHold.value)
      light(pose.glow, SUN, uHold.value)
      along(pose, uNow.value, y, z)

      return
    }

    const built = smooth(-(x - uNow.value) / unit - (seeds[i * 4]! - 0.5) * 0.7, -0.35, 0.25)
    const live = uLive.value[track]!

    pose.wide = pose.deep *= mix(track === YEARS ? 0.5 : 0.3, 1, built)
    along(pose, x, y + (live * 0.3 * built + sin(built * PI) * (0.4 + seeds[i * 4 + 1]! * 1.4)) * unit, z)

    if (track === YEARS) {
      paintWith(pose, chapters[18 + (built > 0.5 ? 5 : 3)]!)
    } else {
      const tone = pose.color.map((value) => value * mix(0.72, 1.12, live)) as Three

      tint(pose.color, [0.55, 0.6, 0.72], 0.6)
      tint(pose.color, tone, built)
      light(
        pose.glow,
        DATA,
        fract((x * 0.22) / unit - time * 0.55 + track * 0.37) ** 18 * Number(kind < 2) * built * live
      )
    }
  }

  /** The five machines. The category and the skill in focus come forward. */
  function machines(pose: Pose, i: number, x: number, y: number, z: number) {
    const { uGroup, uSkill, uSkillLift, uPivot } = uniforms
    const [group, part] = [owners[i * 3 + 1]!, owners[i * 3 + 2]!]
    const near = 1 - smooth(abs(group - uGroup.value), 0, 0.6)
    const own = part === uSkill.value ? uSkillLift.value : 0
    const grow = 1 + own * 0.3
    const pivot = uPivot.value
    const wave = group === 3 && part < 99 ? sin(time * 1.6 + part * 1.9) * 0.1 : 0

    pose.wide = pose.deep *= grow
    along(
      pose,
      mix(x, pivot.x + (x - pivot.x) * grow, Number(own > 0)),
      mix(y, pivot.y + (y - pivot.y) * grow, Number(own > 0)) +
        near * 0.3 +
        sin(time * 0.8 + group * 1.7) * 0.06 +
        wave,
      z + near * 0.5 + own * 1.6
    )
    const dim = 1 - uSkillLift.value * (1 - own) * 0.5

    pose.color.forEach((value, k) => {
      pose.color[k] = value * dim
    })
    light(
      pose.glow,
      pose.color,
      own * 0.45 + (part < 99 ? fract(x * 0.16 - time * 0.45 + part * 0.29) ** 16 * 0.8 * dim : 0)
    )
  }

  /** The planet. It stirs while the chat waits, and a click opens a volcano. */
  function planet(pose: Pose, i: number, x: number, y: number, z: number, kind: number) {
    const { uStir, uBusy, uVent } = uniforms
    const radius = hypot(x, y, z)
    const [nx, ny, nz] = [x / radius, y / radius, z / radius]
    const swell =
      0.35 * sin(ny * 5 + uStir.value * 1.1) * cos(nx * 4 - uStir.value * 0.8) +
      uBusy.value * sin(nz * 9 + uStir.value * 1.6) * 0.9
    let out = radius + swell * (0.2 + uBusy.value * 0.12)
    const t = tapOf(5)

    if (t < 8) {
      const vent = uVent.value
      const gap = acos(min(1, max(-1, nx * vent.x + ny * vent.y + nz * vent.z)))
      const up = smooth(t, 0.5, 1.9) * (1 - smooth(t, 6.4, 7.8))
      const cone = max(0, 1 - gap / 0.58)
      const bowl = smooth(-gap, -0.13, -0.09)
      const stream =
        smooth(sin(atan2(nz, nx) * 5 + sin(gap * 9) * 0.5), 0.35, 0.6) * Number(gap < min(0.8, (t - 1.7) * 0.3))
      const lava = max(stream, bowl * Number(t > 1.5)) * up

      out += radius * 0.54 * up * (cone * cone * 0.35 + cone * 0.65 - bowl * 0.22)
      // The cone has more surface than the ground, so its blocks grow.
      pose.wide = pose.deep *= 1 + min(1, cone * 9) * up * 0.6
      tint(pose.color, ROCK, smooth(cone, 0, 0.2) * up)
      tint(pose.color, LAVA, lava)
      light(pose.glow, LAVA, lava)

      // Some blocks of the crater fly up and fall.
      if (cone > 0.45 && seeds[i * 4 + 3]! > 0.8 && up > 0.9) {
        const go = fract(t * 0.6 + seeds[i * 4]!)

        out += radius * (2.6 * go - 2.6 * go * go)
        light(pose.glow, LAVA, 1)
      }
    } else if (kind > 2 && seeds[i * 4 + 1]! > 0.88) {
      light(pose.glow, SUN, 0.4 + 0.6 * Number(fract(uStir.value * 0.5 + seeds[i * 4 + 3]! * 3) > 0.4))
    }

    spin(pose, 1, time * 0.12)
    along(pose, nx * out, ny * out, nz * out)
    spin(pose, 1, atan2(nx, nz))
    spin(pose, 0, -asin(ny))
  }

  /** The last word. A click blows it up: the letters fall, rest on the ground and climb back. */
  function letters(pose: Pose, i: number, x: number, y: number, z: number) {
    const { uSwap, uTap, uCenters, uFloor, uView } = uniforms
    const [a, b, c, d] = [seeds[i * 4]!, seeds[i * 4 + 1]!, seeds[i * 4 + 2]!, seeds[i * 4 + 3]!]
    const burst = sin(uSwap.value * PI)
    const center = uCenters.value[6]!

    along(
      pose,
      x + (a - 0.5) * burst * 9,
      y + (b - 0.5) * burst * 7,
      z + sin(time * 1.1 + x * 0.7) * 0.22 + (c - 0.5) * burst * 6
    )
    spin(pose, 0, uSwap.value * PI * 2)
    const t = tapOf(6)

    if (t > 11) {
      return
    }

    const [fromX, fromY] = [pose.at[0] + center.x - uTap.value.x, pose.at[1] + center.y - uTap.value.y]
    const reach = hypot(fromX, fromY) || 0.001
    const age = t - reach * 0.03
    const back = smooth((t - 6 - a * 1.6) / 3.2, 0, 1)

    if (age <= 0 || back === 1) {
      return
    }

    const pull = 13
    const push = 1 + b * 3.6
    const ground = uFloor.value + a * a * 0.5 - center.y
    const rise = (fromY / reach) * push * 0.8 + 2.5 + d * 5
    const land = (rise + sqrt(rise * rise + 2 * pull * max(0.1, pose.at[1] - ground))) / pull
    const fly = min(age, land)
    const edge = uView.value.x / 2 - b
    const fallen: Three = [
      min(edge, max(-edge, pose.at[0] + center.x + ((fromX / reach) * push + (d - 0.5) * 3) * fly)) - center.x,
      age < land ? pose.at[1] + rise * age - (pull / 2) * age * age : ground,
      pose.at[2] + (c - 0.4) * 2 * fly,
    ]

    pose.at.forEach((value, k) => {
      pose.at[k] = mix(fallen[k]!, value, back)
    })
    spin(pose, 0, (fly / land + back) * PI * 2)
    spin(pose, 2, (fly / land) * PI * 2)
    tint(pose.color, toys[floor(d * 9)]!, smooth(age, 0, 0.25) * (1 - back) * 0.7)
  }

  /** A block at rest in one shape. */
  function rest(shape: number, i: number, pose: Pose) {
    const { uCenters, uFly, uWorld } = uniforms

    reset(pose, shape)

    if (shape === 0) {
      shore(pose, i)
    } else if (shape === 2) {
      // Halfway through a flight, the block belongs to the next world.
      const go = smooth(uFly.value, seeds[i * 4]! * 0.45, 0.55 + seeds[i * 4]! * 0.45)
      const arc = sin(go * PI)

      island(pose, i, Number(go > 0.5), go > 0.5 ? uWorld.value.y : uWorld.value.x)

      for (let k = 0; k < 3 && arc > 0.001; k++) {
        pose.at[k]! += (seeds[i * 4 + 1 + k]! - 0.5) * arc * 12
      }

      pose.wide = pose.deep *= 1 - arc * 0.6
    } else {
      const from = (shape - 1) * count + i
      const [x, y, z, size] = [places[from * 4]!, places[from * 4 + 1]!, places[from * 4 + 2]!, places[from * 4 + 3]!]
      const kind = paints[from * 2]!

      pose.wide = pose.deep = size

      if (kind !== PHOTO) {
        paintWith(pose, chapters[shape * 6 + kind]!)
      }

      if (shape === 1) {
        bust(pose, i, x, y, z, kind === PHOTO)
      } else if (shape === 3) {
        tracks(pose, i, x, y, z, kind)
      } else if (shape === 4) {
        machines(pose, i, x, y, z)
      } else if (shape === 5) {
        planet(pose, i, x, y, z, kind)
      } else {
        letters(pose, i, x, y, z)
      }
    }

    const center = uCenters.value[shape]!

    pose.at[0] += center.x
    pose.at[1] += center.y
    pose.at[2] += center.z

    // Small steps in brightness keep the blocks apart. The photo stays clean.
    if (shape !== 1) {
      const step = 0.86 + seeds[i * 4 + 2]! * 0.28

      pose.color.forEach((value, k) => {
        pose.color[k] = value * step
      })
    }
  }

  /** Moves a block to its next shape. Each block leaves at its own moment, so the body pours. */
  function travel(pose: Pose, shape: number, i: number, share: number) {
    const go = smooth(share, seeds[i * 4]! * 0.45, 0.55 + seeds[i * 4]! * 0.45)

    if (!go) {
      return
    }

    rest(shape, i, next)
    const arc = sin(go * PI)
    const { uFlight } = uniforms

    if (go > 0.5) {
      pose.axes.set(next.axes)
    }

    for (let k = 0; k < 3; k++) {
      pose.at[k] = mix(pose.at[k]!, next.at[k]!, go) + (seeds[i * 4 + 1 + k]! - 0.5) * arc * 5 * uFlight.value.y
      pose.glow[k] = mix(pose.glow[k]!, next.glow[k]!, go)
    }

    pose.at[1] += arc * uFlight.value.z
    pose.at[2] += arc * 1.6
    tint(pose.color, next.color, go)
    pose.wide = mix(pose.wide, next.wide, go) * (1 - arc * 0.45)
    pose.deep = mix(pose.deep, next.deep, go) * (1 - arc * 0.45)
    spin(pose, 0, arc * PI)
  }

  return {
    /** Reads the clock once for all blocks of a frame. */
    begin() {
      time = uniforms.uTime.value
    },
    /** Where a block is now. */
    read(i: number, pose: Pose) {
      const { uProgress, uLeap, uGoal, uIntro, uWind, uGold } = uniforms
      const progress = min(6, max(0, uProgress.value))
      const shape = floor(progress + 1e-4)

      rest(shape, i, pose)

      if (progress - shape > 0.001) {
        travel(pose, shape + 1, i, progress - shape)
      }

      if (uLeap.value > 0) {
        travel(pose, uGoal.value, i, uLeap.value)
      }

      if (uGold.value.z < 9) {
        const ring = uGold.value.z * 9 - hypot(pose.at[0] - uGold.value.x, pose.at[1] - uGold.value.y)

        tint(
          pose.color,
          [1, 0.52, 0.04],
          smooth(ring, 0, 1.2) * (1 - smooth(uGold.value.z + seeds[i * 4]!, 6.6, 7.6)) * 0.94
        )
      }

      // First paint: blocks fly in from depth.
      const enter = smooth(uIntro.value, seeds[i * 4 + 3]! * 0.5, 0.5 + seeds[i * 4 + 3]! * 0.5)

      if (enter < 1) {
        for (let k = 0; k < 3; k++) {
          pose.at[k]! += (seeds[i * 4 + 1 + k]! - 0.5) * (1 - enter) * 20
        }

        pose.wide *= enter
        pose.deep *= enter
      }

      pose.at[1] += uWind.value * (seeds[i * 4 + 2]! - 0.35)
    },
  }
}
