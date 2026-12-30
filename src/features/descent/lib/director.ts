import { createPainter, DEPTH } from '@/features/descent/lib/painter'
import type { ExplicitTheme as Theme } from '@/lib/theme-preference'

/**
 * The site is high above the map. This module plays the way between both.
 * off: nothing to see. pull: a hand pulls the edge of the page. down: the page is torn and the visitor falls.
 * wait: the clouds above the map, while it loads. out: the clouds open. up: the way back. in: the page closes again.
 */
export type Act = 'off' | 'pull' | 'down' | 'wait' | 'out' | 'up' | 'in'

/** Seconds of each act. `veil` is the time of the clouds before the way up starts. */
const TIMES = { tear: 0.6, down: 3.1, wait: 0.45, out: 0.8, veil: 0.75, up: 2.7, in: 0.9 }
/** Screens in one second, slowly down in the clouds. */
const DRIFT = 0.32
/** The edge moves this part of the window before it tears. */
const REACH = 0.36
/** Meters of the counter: at the site, and at the clouds. */
const [TOP, LOW] = [9999, 1000]

type Hooks = {
  /** The painted window hides the page now, so the next page can come. */
  onCover: (href: string) => void
  onAct: (act: Act) => void
  onMeters: (meters: number) => void
  /** Pixels that the lower edge of the page moved up. */
  onLift: (pixels: number) => void
}

const soft = (part: number) => (part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2)
const clamp = (value: number) => Math.min(1, Math.max(0, value))

function createDirector() {
  let act: Act = 'off'
  let hooks: Hooks | null = null
  let painter: ReturnType<typeof createPainter> | null = null
  let theme: Theme = 'light'
  let still = false
  let frame = 0
  let last = 0
  /** Seconds in this act. */
  let clock = 0
  let depth = DEPTH
  let gap = 0
  let wanted = 0
  let from = 0
  let hand = 0
  let tent = 1
  let href = ''
  let covered = false
  /** From 0 to 1: how much of the map is here, and what the counter shows. */
  let load = 0
  let shown = 0
  /** What starts when the clouds open, and what the map does before the way up. */
  let land: (() => void) | null = null
  let leave: (() => void) | null = null
  /** True when the page of the site is ready behind the paint. */
  let home = false
  const calm: (() => void)[] = []

  function releaseWaiters() {
    for (const ready of calm.splice(0)) {
      ready()
    }
  }

  function enter(next: Act) {
    act = next
    clock = 0
    hooks?.onAct(next)

    if (next === 'wait') {
      releaseWaiters()
    }

    if (next !== 'off' && !frame) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }

  function cover() {
    if (!covered) {
      covered = true
      hooks?.onCover(href)
    }
  }

  function move(seconds: number) {
    const whole = painter?.whole ?? 1

    clock += seconds

    if (act === 'pull') {
      // A spring: it follows the hand, and goes back when the hand lets go.
      gap += (wanted - gap) * (1 - Math.exp(-seconds * (wanted ? 14 : 9)))
      hooks?.onLift(gap)

      if (!wanted && gap < 1) {
        gap = 0
        hooks?.onLift(0)
        enter('off')
      }
    } else if (act === 'down') {
      const torn = clamp(clock / TIMES.tear)

      gap = from + (whole - from) * torn ** 3
      tent = 1 - torn
      depth = DEPTH * soft(clamp(clock / TIMES.down))

      if (torn < 1) {
        hooks?.onLift(gap)
      } else if (!covered) {
        hooks?.onLift(0)
        cover()
      }

      if (clock >= TIMES.down) {
        enter('wait')
      }
    } else if (act === 'wait' || act === 'out') {
      depth += seconds * (act === 'out' ? DRIFT + clock * 9 : DRIFT)
      shown += (load - shown) * (1 - Math.exp(-seconds * 7))

      if (act === 'wait' && land && clock > TIMES.wait && shown > 0.985) {
        land()
        land = null
        enter('out')
      } else if (act === 'out' && clock > TIMES.out) {
        gap = 0
        enter('off')
      }
    } else if (act === 'up') {
      const part = clamp((clock - TIMES.veil) / TIMES.up)

      if (clock > TIMES.veil) {
        cover()
      }

      // Without the page of the site, the way up stops just below it.
      depth = part ? DEPTH * (1 - soft(home ? part : Math.min(part, 0.93))) : depth - seconds * clock * 2

      if (part >= 1 && home) {
        enter('in')
      }
    } else if (act === 'in') {
      const part = clamp(clock / TIMES.in)

      gap = whole * (1 - part) ** 3
      tent = 0
      hooks?.onLift(gap * 0.4)

      if (part >= 1) {
        gap = 0
        hooks?.onLift(0)
        enter('off')
      }
    }
  }

  function tick(now: number) {
    const seconds = Math.min(0.05, (now - last) / 1000)
    const before = depth

    last = now
    move(seconds)
    painter?.paint({ theme, depth, speed: seconds ? (depth - before) / seconds : 0, gap, hand, tent })
    hooks?.onMeters(
      Math.round(act === 'wait' || act === 'out' ? LOW * (1 - shown) : TOP - (TOP - LOW) * clamp(depth / DEPTH))
    )
    frame = act === 'off' ? 0 : requestAnimationFrame(tick)
  }

  return {
    get act() {
      return act
    },
    /** Connects the drawing. `first` is the act of a page that opens directly. */
    mount(canvas: HTMLCanvasElement, next: Hooks, options: { still: boolean; first: Act }) {
      painter = createPainter(canvas)
      painter.resize()
      hooks = next
      still = options.still

      if (options.first === 'wait') {
        this.cloud()
      } else {
        enter('off')
      }

      const sizes = new ResizeObserver(() => painter?.resize())

      sizes.observe(canvas)

      return () => {
        sizes.disconnect()
        cancelAnimationFrame(frame)
        frame = 0
        hooks?.onLift(0)
        gap = wanted = from = shown = load = 0
        act = 'off'
        land = null
        painter = hooks = null
        releaseWaiters()
      }
    },
    setTheme(next: Theme) {
      theme = next
    },
    /** The clouds above the map, at once. */
    cloud() {
      gap = painter?.whole ?? 1
      tent = shown = load = 0
      depth = DEPTH
      enter('wait')
    },
    /** `part` goes from 0 to 1, where the page tears. */
    pull(part: number, x: number) {
      wanted = (1 - Math.exp(-part * 1.9)) * REACH * window.innerHeight
      hand = x

      if (act === 'off') {
        tent = 1
        depth = 0
        enter('pull')
      }
    },
    release() {
      wanted = 0
    },
    /** From the site down to the map. */
    dive(to: string, x = window.innerWidth / 2) {
      if (act !== 'off' && act !== 'pull') {
        return
      }

      href = to
      covered = false
      from = gap
      hand = x
      depth = wanted = shown = load = 0
      enter('down')
    },
    /** From the map up to the site. */
    climb(to: string) {
      if (act !== 'off') {
        return
      }

      href = to
      covered = home = false
      gap = painter?.whole ?? 1
      tent = 0
      depth = DEPTH
      leave?.()
      enter('up')
    },
    /** The page of the site is there. */
    arrive() {
      home = true
    },
    /** The map tells how much of it is here. */
    report(part: number) {
      load = part
    },
    /** Heavy work waits until the fast part is over. */
    quiet: () =>
      new Promise<void>((ready) => {
        if (act === 'down') {
          calm.push(ready)
        } else {
          ready()
        }
      }),
    /** The map is ready: `start` runs when the clouds open. */
    open(start: () => void) {
      load = 1

      if (act === 'wait' || act === 'down') {
        land = start

        if (still) {
          shown = 1
        }
      } else {
        start()
      }
    },
    /** What the camera of the map does before the way up. */
    onLeave(next: (() => void) | null) {
      leave = next

      if (!next) {
        land = null
      }
    },
  }
}

/** One way for the whole site: both pages and the painted window share it. */
export const director = createDirector()
