import * as THREE from 'three'
import type { Arm } from '@/features/stage/lib/arm'
import { CONTROLS, HOME, PLANET, STACK, TIME, TURNS, WORDS } from '@/features/stage/lib/config'
import type { Crate } from '@/features/stage/lib/crate'
import { focusSkill, moveGate, stageSignal } from '@/features/stage/lib/signal'
import type { Sightings } from '@/features/stage/lib/sightings'
import type { Space } from '@/features/stage/lib/space'
import { snapTime, whenOf } from '@/features/stage/lib/timeline'
import type { Turns } from '@/features/stage/lib/turns'
import type { Guest, Visitors } from '@/features/stage/lib/visitors'

type PointerOptions = {
  space: Space
  turns: Turns
  sightings: Sightings
  crate: Crate | null
  visitors: Visitors | null
  arm: Arm | null
}

/** The hand of the visitor: hover, drag and click on the scene. */
export function createPointer({ space, turns, sightings, crate, visitors, arm }: PointerOptions) {
  const { uniforms, route, camera, view, fit, today, touch, still, onScreen, bodySide, busy } = space
  /** Place in world units. `strength` is 0 when the pointer is not over the scene. */
  const pointer = { x: 0, y: 0, strength: 0 }
  const spot = new THREE.Vector3()

  /** True when a screen point is on the crate. */
  function onCrate(event: MouseEvent) {
    if (!crate?.ready || (event.target as Element).closest?.(CONTROLS)) {
      return false
    }

    spot.copy(crate.position).project(camera)
    const reach = (crate.size * view.height) / view.h

    return (
      Math.hypot(
        (spot.x * 0.5 + 0.5) * view.width - event.clientX,
        (0.5 - spot.y * 0.5) * view.height - event.clientY
      ) < reach
    )
  }

  /** The drone or the bird at a screen point, while the arm is free. A small guest is still easy to hit. */
  function guestAt(event: MouseEvent) {
    if (!visitors || arm?.busy || (event.target as Element).closest?.(CONTROLS)) {
      return undefined
    }

    return visitors.find((position, size) => {
      const { x, y, unit } = onScreen(position)

      return Math.hypot(x - event.clientX, y - event.clientY) < Math.max(touch ? 44 : 24, size * unit * 0.6)
    })
  }

  /** True on the header, the footer and other parts that are not the scene. */
  const outside = (target: EventTarget | null) => !(target instanceof Element) || !target.closest('main')
  /** Place of the pointer while it turns a shape. */
  let grip: number | null = null
  /** Place of the pointer while it drags the gate of the timeline. */
  let pull: number | null = null
  let dragged = 0
  /** The guest under the pointer at the start of a click. It flies on before the click ends. */
  let aimed: Guest | undefined

  /** The skill under a point: the one in the list, or the smallest one on the canvas. */
  function skillAt(event: MouseEvent) {
    const chip = (event.target as Element).closest<HTMLElement>('[data-skill]')

    if (chip) {
      return Number(chip.dataset.skill)
    }

    if (!route.rests(STACK, 0.12) || (event.target as Element).closest("[data-part='skills']")) {
      return -1
    }

    let best = -1
    let least = Infinity

    fit.boxes.forEach((_, i) => {
      const { x, y, width, height } = sightings.skillBox(i)

      if (
        Math.abs(event.clientX - x) < width / 2 + 3 &&
        Math.abs(event.clientY - y) < height / 2 + 3 &&
        width * height < least
      ) {
        ;[best, least] = [i, width * height]
      }
    })

    return best
  }

  /** Shape that a drag from this point would turn. */
  const gripAt = (event: PointerEvent) => {
    const shape = TURNS.find((name) => route.rests(name, 0.12))

    return shape !== undefined &&
      !(event.target as Element).closest(`${CONTROLS}, ${WORDS}`) &&
      (event.clientX / view.width - 0.5) * bodySide() > 0.02
      ? shape
      : -1
  }

  const point = (event: MouseEvent) => {
    pointer.x = (event.clientX / view.width - 0.5) * view.w
    pointer.y = (0.5 - event.clientY / view.height) * view.h
  }

  /** What the hand can do here. The page shows the cursor for it. */
  function reachAt(event: PointerEvent, when: number | null, over: boolean) {
    if (grip !== null || (pull !== null && dragged > 6)) {
      return 'held'
    }

    if (when !== null && !over) {
      return stageSignal.hold === 'anchor' ? 'turn' : 'press'
    }

    if (over || (stageSignal.skill >= 0 && !(event.target as Element).closest('[data-skill]'))) {
      return 'press'
    }

    return gripAt(event) >= 0 ? 'turn' : ''
  }

  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === 'touch') {
      return
    }

    if (grip !== null) {
      turns.drag(((event.clientX - grip) / view.width) * 7)
      dragged += Math.abs(event.clientX - grip)
      grip = event.clientX
    }

    if (pull !== null) {
      dragged += Math.abs(event.clientX - pull)
      pull = event.clientX

      if (dragged > 6) {
        moveGate(dateAt(event), 'anchor')
      }
    }

    point(event)
    const root = document.documentElement

    if (outside(event.target)) {
      pointer.strength = 0
      crate?.hover(false)
      focusSkill(-1)
      delete root.dataset.reach

      return
    }

    pointer.strength = 1
    const crated = onCrate(event)
    const over = crated || guestAt(event) !== undefined

    crate?.hover(crated)
    focusSkill(skillAt(event))
    const when = timeAt(event)

    if (when !== null && pull === null && stageSignal.hold !== 'anchor') {
      moveGate(when, 'follow')
    }

    const reach = reachAt(event, when, over)

    if (reach) {
      root.dataset.reach = reach
    } else {
      delete root.dataset.reach
    }
  }

  /** The date at the horizontal place of the pointer. */
  const dateAt = (event: MouseEvent) =>
    THREE.MathUtils.clamp(
      whenOf((event.clientX / view.width - 0.5) * view.w - uniforms.uCenters.value[TIME]!.x, today, fit.time),
      2023,
      today
    )

  /** The date under the pointer, or null when it is not on the timeline. */
  function timeAt(event: MouseEvent) {
    const y = (0.5 - event.clientY / view.height) * view.h - uniforms.uCenters.value[TIME]!.y

    if (
      !route.rests(TIME, 0.12) ||
      Math.abs(y) > 3.1 * uniforms.uUnit.value ||
      (event.target as Element).closest(`${CONTROLS}, ${WORDS}`)
    ) {
      return null
    }

    return dateAt(event)
  }

  const onDown = (event: PointerEvent) => {
    const shape = event.pointerType === 'touch' || event.button || outside(event.target) ? -1 : gripAt(event)

    dragged = 0
    aimed = outside(event.target) ? undefined : guestAt(event)

    if (shape >= 0 && !still) {
      grip = event.clientX
      turns.held = shape
      // A drag must not select the text of the page.
      event.preventDefault()
    } else if (
      !still &&
      event.pointerType !== 'touch' &&
      !event.button &&
      !outside(event.target) &&
      !onCrate(event) &&
      !aimed &&
      timeAt(event) !== null
    ) {
      pull = event.clientX
      event.preventDefault()
    }
  }

  const onUp = () => {
    grip = null
    turns.held = -1

    if (pull !== null && dragged > 6) {
      moveGate(snapTime(stageSignal.when, today), 'anchor')
    }

    pull = null
  }

  const onLeave = () => {
    pointer.strength = 0
    onUp()
  }

  const onClick = (event: MouseEvent) => {
    if (outside(event.target)) {
      return
    }

    const skill = skillAt(event)
    const free = !(event.target as Element).closest(CONTROLS)

    if (stageSignal.chapter === 'skills') {
      focusSkill(skill)
    }

    // Keyboard clicks have no position, and the end of a drag is not a click.
    if (still || !event.detail || !free || dragged > 6) {
      return
    }

    if (aimed && visitors?.sees(aimed) && !arm?.busy) {
      arm?.answer(aimed)
      delete document.documentElement.dataset.reach

      return
    }

    if (onCrate(event)) {
      // Some crates hold fruit. Some hold parrots.
      if (crate?.smash() === 'birds') {
        visitors?.release(crate.position)
      }

      delete document.documentElement.dataset.reach

      return
    }

    const when = timeAt(event)

    if (when !== null) {
      // The first click fixes the gate, the next one frees it. A finger has no hover, so each tap fixes it again.
      const free = !touch && stageSignal.hold === 'anchor'

      moveGate(free ? when : snapTime(when, today), free ? 'follow' : 'anchor')
    }

    const shape = Math.round(uniforms.uProgress.value)

    point(event)

    if (busy(shape)) {
      return
    }

    uniforms.uTap.value.set(pointer.x, pointer.y, 0)
    uniforms.uTapOn.value = shape

    if (shape === HOME) {
      uniforms.uShore.value.set(uniforms.uShore.value.y, 1 - uniforms.uShore.value.y)
    } else if (shape === PLANET) {
      turns.openVent()
    }

    if (stageSignal.chapter === 'projects' && gripAt(event as PointerEvent) >= 0) {
      turns.push(pointer.x)
    }
  }

  const listeners = new AbortController()
  const { signal } = listeners

  window.addEventListener('pointermove', onPointer, { passive: true, signal })
  window.addEventListener('pointerdown', onDown, { signal })
  window.addEventListener('pointerup', onUp, { signal })
  document.documentElement.addEventListener('pointerleave', onLeave, { signal })
  document.addEventListener('click', onClick, { signal })

  return {
    at: pointer,
    dispose() {
      listeners.abort()
      delete document.documentElement.dataset.reach
    },
  }
}
