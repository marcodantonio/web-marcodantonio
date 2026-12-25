/** What each key does while it is down: walk or steer (right, back), turn the camera (side, up), or run. */
const WALK: Record<string, [x: number, z: number]> = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }
const LOOK: Record<string, [side: number, up: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
}
const RUN = ['ShiftLeft', 'ShiftRight']
/** Keys that do one thing. */
const ONCE = [
  'KeyE',
  'KeyP',
  'Enter',
  'Space',
  'KeyM',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
]
/** Pixels that a finger can move during a tap. */
const TAP = 6

type InputOptions = {
  canvas: HTMLCanvasElement
  /** The round control for a thumb. Its first child is the knob. */
  stick: HTMLElement
  /** A tap on a point of the canvas, in pixels. */
  onTap: (left: number, top: number) => void
  onTurn: (angle: number, up: number) => void
  /** More than 1 goes away. */
  onZoom: (by: number) => void
  onKey: (code: string) => void
}

/** The hands of the visitor: tap, drag, pinch, wheel, keys and the stick. */
export function createInput({ canvas, stick, onTap, onTurn, onZoom, onKey }: InputOptions) {
  const held = new Set<string>()
  const fingers = new Map<number, { x: number; y: number }>()
  const thumb = { x: 0, z: 0 }
  let dragged = 0
  const listeners = new AbortController()
  const { signal } = listeners
  /** Pixels between two fingers. */
  const spread = () => {
    const [a, b] = [...fingers.values()]

    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  const sum = (keys: Record<string, [number, number]>): [number, number] =>
    [...held].reduce<[number, number]>(
      ([a, b], code) => [a + (keys[code]?.[0] ?? 0), b + (keys[code]?.[1] ?? 0)],
      [0, 0]
    )

  canvas.addEventListener(
    'pointerdown',
    (event) => {
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      canvas.setPointerCapture(event.pointerId)
      // Two fingers are never a tap.
      dragged = fingers.size > 1 ? Infinity : 0
    },
    { signal }
  )
  canvas.addEventListener(
    'pointermove',
    (event) => {
      const finger = fingers.get(event.pointerId)

      if (!finger) {
        return
      }

      const before = fingers.size === 2 ? spread() : 0
      const [right, down] = [event.clientX - finger.x, event.clientY - finger.y]

      dragged += Math.abs(right) + Math.abs(down)
      Object.assign(finger, { x: event.clientX, y: event.clientY })

      if (before) {
        onZoom(before / Math.max(1, spread()))
      } else if (fingers.size === 1 && dragged > TAP) {
        onTurn(right * -0.006, down * 0.004)
      }
    },
    { signal }
  )
  canvas.addEventListener(
    'pointerup',
    (event) => {
      const tapped = fingers.size === 1 && dragged <= TAP && event.button === 0

      fingers.delete(event.pointerId)

      if (tapped) {
        const { left, top } = canvas.getBoundingClientRect()

        onTap(event.clientX - left, event.clientY - top)
      }
    },
    { signal }
  )
  canvas.addEventListener('pointercancel', (event) => fingers.delete(event.pointerId), { signal })
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      onZoom(Math.exp(event.deltaY * 0.0014))
    },
    { signal, passive: false }
  )

  function moveThumb(event: PointerEvent | null) {
    if (event) {
      const { left, top, width, height } = stick.getBoundingClientRect()
      const [x, z] = [((event.clientX - left) / width) * 2 - 1, ((event.clientY - top) / height) * 2 - 1]
      const far = Math.max(1, Math.hypot(x, z))

      Object.assign(thumb, { x: x / far, z: z / far })
    } else {
      Object.assign(thumb, { x: 0, z: 0 })
    }

    ;(stick.firstElementChild as HTMLElement).style.translate = `${thumb.x * 60}% ${thumb.z * 60}%`
  }

  stick.addEventListener(
    'pointerdown',
    (event) => {
      stick.setPointerCapture(event.pointerId)
      moveThumb(event)
    },
    { signal }
  )
  stick.addEventListener('pointermove', (event) => stick.hasPointerCapture(event.pointerId) && moveThumb(event), {
    signal,
  })

  for (const end of ['pointerup', 'pointercancel'] as const) {
    stick.addEventListener(end, () => moveThumb(null), { signal })
  }

  window.addEventListener(
    'keydown',
    (event) => {
      const target = event.target as Element
      const { code } = event

      // Fields and open dialogs keep their keys, and a button in focus keeps Enter and Space.
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        target.closest?.('input, textarea, select, dialog, [popover]') ||
        (['Enter', 'Space'].includes(code) && target.closest?.('a, button'))
      ) {
        return
      }

      if (code in WALK || code in LOOK || RUN.includes(code)) {
        event.preventDefault()
        held.add(code)
      } else if (ONCE.includes(code) && !event.repeat) {
        event.preventDefault()
        onKey(code)
      }
    },
    { signal }
  )
  window.addEventListener('keyup', (event) => held.delete(event.code), { signal })
  window.addEventListener('blur', () => held.clear(), { signal })

  return {
    /** Right and back, from -1 to 1. */
    get move() {
      const [x, z] = sum(WALK)

      return x || z ? { x, z } : thumb
    },
    /** Side and up of the camera. */
    get spin() {
      return sum(LOOK)
    },
    /** The stick at its edge runs too. */
    get runs() {
      return RUN.some((code) => held.has(code)) || Math.hypot(thumb.x, thumb.z) > 0.96
    },
    dispose() {
      listeners.abort()
    },
  }
}
