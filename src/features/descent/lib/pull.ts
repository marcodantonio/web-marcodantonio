/** Milliseconds without a wheel before a new pull can start, so the rest of a fast scroll does not tear the page. */
const REST = 170
/** Milliseconds without a wheel before the edge goes back. */
const HOLD = 320
/** The most pixels that one turn of a wheel counts. */
const NOTCH = 70
/** Pixels of pulling that tear the page. A finger pulls more than a wheel. */
const STRONG = 1500
const FINGER = 3.4

type PullOptions = {
  /** True where a pull can start. */ ready: () => boolean
  onPull: (part: number, x: number) => void
  onRelease: () => void
  onTear: (x: number) => void
}

const atBottom = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2

/** Feels a pull on the lower edge of the page, with a wheel, a trackpad or a finger. Returns what stops it. */
export function watchPull({ ready, onPull, onRelease, onTear }: PullOptions) {
  const listeners = new AbortController()
  const options = { signal: listeners.signal, passive: true }
  let force = 0
  let lastWheel = 0
  let pulls = false
  let finger: { y: number } | null = null
  let timer = 0
  let hand = 0

  function release() {
    if (pulls) {
      onRelease()
    }

    pulls = false
    force = 0
  }

  function pull(by: number) {
    pulls = true
    force = Math.max(0, force + by)

    if (force >= STRONG) {
      pulls = false
      force = 0
      onTear(hand)
    } else if (force) {
      onPull(force / STRONG, hand)
    } else {
      release()
    }
  }

  window.addEventListener(
    'wheel',
    (event) => {
      const now = event.timeStamp
      const fresh = now - lastWheel > REST

      lastWheel = now
      hand = event.clientX
      const free =
        !(event.target as Element).closest?.('[data-lenis-prevent], dialog, textarea:focus') && !event.ctrlKey

      if (!ready() || !free || !(pulls || (fresh && event.deltaY > 0 && atBottom()))) {
        return
      }

      // Some mice count in lines.
      pull(Math.max(-NOTCH * 3, Math.min(NOTCH, event.deltaY * (event.deltaMode ? 24 : 1))))
      window.clearTimeout(timer)
      timer = window.setTimeout(release, HOLD)
    },
    options
  )
  window.addEventListener(
    'touchstart',
    ({ touches }) => {
      finger = touches.length === 1 && ready() && atBottom() ? { y: touches[0]!.clientY } : null
    },
    options
  )
  window.addEventListener(
    'touchmove',
    ({ touches: [touch] }) => {
      if (!finger || !touch || !ready()) {
        return
      }

      const up = finger.y - touch.clientY

      finger.y = touch.clientY
      hand = touch.clientX

      if (pulls || (up > 0 && atBottom())) {
        pull(up * FINGER)
      }
    },
    options
  )

  for (const end of ['touchend', 'touchcancel'] as const) {
    window.addEventListener(
      end,
      () => {
        finger = null
        release()
      },
      options
    )
  }

  return () => {
    window.clearTimeout(timer)
    listeners.abort()
    release()
  }
}
