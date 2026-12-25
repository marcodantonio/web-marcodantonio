import { load, save } from '@/features/explore/lib/store'

/** All sounds come from the browser itself: noise and simple waves, no files. */
const LOUD = 1.2
/** Beats in one minute of the waltz, and its chords: a low note and two more, in half steps above the first. */
const [TEMPO, LOWEST] = [168, 110]
const CHORDS = [
  [0, 16, 19],
  [9, 12, 16],
  [5, 9, 12],
  [7, 11, 14],
] as const
const TUNE = [28, 0, 26, 24, 0, 23, 21, 24, 0, 19, 23, 26]

export type Noise = 'sea' | 'wind' | 'rain' | 'rumble'
/** How loud each noise is now, and the motor and the waltz, from 0 to 1. */
export type Levels = Record<Noise, number> & { waltz: number; motor: { kind: 'boat' | 'car'; speed: number } | null }
export type Sign =
  | 'step'
  | 'jump'
  | 'coin'
  | 'hit'
  | 'splash'
  | 'boom'
  | 'thunder'
  | 'whoosh'
  | 'beep'
  | 'go'
  | 'win'
  | 'lose'
  | 'shutter'

/** Filter of each noise, and its loudest value. */
const NOISES: Record<Noise, { type: BiquadFilterType; tone: number; most: number }> = {
  sea: { type: 'lowpass', tone: 520, most: 0.16 },
  wind: { type: 'bandpass', tone: 420, most: 0.5 },
  rain: { type: 'highpass', tone: 2400, most: 0.09 },
  rumble: { type: 'lowpass', tone: 95, most: 1.1 },
}
/** Notes of the short tunes, in half steps above A, each one 90 ms after the last. */
const TUNES: Partial<Record<Sign, number[]>> = {
  coin: [36, 43],
  beep: [24],
  go: [36],
  win: [24, 28, 31, 36, 40],
  lose: [19, 15, 12],
}

const toneOf = (steps: number) => LOWEST * 2 ** (steps / 12)

export type Sound = ReturnType<typeof createSound>

/** The sounds of the map. The browser lets them start only after the first touch or key. */
export function createSound() {
  let on = load('sound', true)
  let desk: ReturnType<typeof build> | null = null
  const listeners = new AbortController()

  function build() {
    const context = new AudioContext()
    const main = context.createGain()
    const soft = context.createDynamicsCompressor()
    const hiss = context.createBuffer(1, context.sampleRate * 3, context.sampleRate)

    hiss.getChannelData(0).forEach((_, i, all) => {
      all[i] = Math.random() * 2 - 1
    })
    main.gain.value = on ? LOUD : 0
    main.connect(soft).connect(context.destination)

    /** Noise through a filter. Without an end it plays until the page goes. */
    function noise(type: BiquadFilterType, tone: number, loud: number, start = context.currentTime, end?: number) {
      const source = new AudioBufferSourceNode(context, { buffer: hiss, loop: true })
      const filter = new BiquadFilterNode(context, { type, frequency: tone })
      const gain = new GainNode(context, { gain: loud })

      source.connect(filter).connect(gain).connect(main)
      source.start(start, Math.random() * 2)

      if (end !== undefined) {
        source.stop(end)
      }

      return { gain: gain.gain, tone: filter.frequency }
    }

    const noises = Object.fromEntries(
      Object.entries(NOISES).map(([name, { type, tone }]) => [name, noise(type, tone, 0)])
    ) as Record<Noise, ReturnType<typeof noise>>
    const motor = new OscillatorNode(context, { type: 'sawtooth', frequency: 50 })
    const dull = new BiquadFilterNode(context, { type: 'lowpass', frequency: 300 })
    const power = new GainNode(context, { gain: 0 })

    motor.connect(dull).connect(power).connect(main)
    motor.start()

    return { context, main, noise, noises, motor, dull, power, beat: 0, count: 0 }
  }

  function wake() {
    if (on) {
      desk ??= build()
      void desk.context.resume()
    }
  }

  /** One note that fades. */
  function note(
    tone: number,
    start: number,
    seconds: number,
    loud: number,
    type: OscillatorType = 'triangle',
    to = tone
  ) {
    const { context, main } = desk!
    const wave = new OscillatorNode(context, { type, frequency: tone })
    const gain = new GainNode(context, { gain: 0 })

    wave.frequency.exponentialRampToValueAtTime(to, start + seconds)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(loud, start + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    wave.connect(gain).connect(main)
    wave.start(start)
    wave.stop(start + seconds)
  }

  /** Noise that starts at once and fades, while its tone goes down. */
  function blow(type: BiquadFilterType, tone: number, to: number, seconds: number, loud: number, after = 0) {
    const start = desk!.context.currentTime + after
    const { gain, tone: filter } = desk!.noise(type, tone, 0, start, start + seconds)

    gain.setValueAtTime(loud, start)
    gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    filter.setValueAtTime(tone, start)
    filter.exponentialRampToValueAtTime(to, start + seconds)
  }

  const signs: Record<Exclude<Sign, 'coin' | 'beep' | 'go' | 'win' | 'lose'>, (force: number, now: number) => void> = {
    step: (force) => blow('bandpass', 900, 500, 0.06, 0.05 * force),
    jump: (force, now) => note(260, now, 0.16, 0.12 * force, 'triangle', 520),
    hit: (force, now) => {
      blow('lowpass', 900, 120, 0.22, 0.5 * force)
      note(120, now, 0.2, 0.4 * force, 'sine', 45)
    },
    splash: (force) => blow('bandpass', 1800, 400, 0.6, 0.32 * force),
    boom: (force, now) => {
      blow('lowpass', 1600, 60, 1.5, 1.2 * force)
      note(95, now, 0.9, 0.9 * force, 'sine', 28)
    },
    thunder: (force) => {
      blow('lowpass', 500, 50, 3.2, 1.1 * force)
      blow('lowpass', 900, 90, 0.5, 0.6 * force, 0.25)
    },
    whoosh: (force) => blow('bandpass', 300, 2600, 0.8, 0.28 * force),
    shutter: () => {
      blow('highpass', 3000, 2000, 0.05, 0.3)
      blow('highpass', 2400, 1600, 0.07, 0.25, 0.11)
    },
  }

  /** The waltz of the stage: one low note and two high ones, and a tune above. It writes the notes a bit before their time. */
  function playWaltz(loud: number) {
    const {
      context: { currentTime },
    } = desk!

    if (loud < 0.03) {
      desk!.beat = 0

      return
    }

    if (desk!.beat < currentTime) {
      desk!.beat = currentTime + 0.05
      desk!.count = 0
    }

    while (desk!.beat < currentTime + 0.2) {
      const { beat, count } = desk!
      const [low, ...high] = CHORDS[Math.floor(count / 3) % CHORDS.length]!
      const tune = TUNE[count % TUNE.length]

      if (count % 3 === 0) {
        note(toneOf(low), beat, 0.5, 0.2 * loud)
      } else {
        high.forEach((step) => note(toneOf(step + 12), beat, 0.16, 0.05 * loud))
      }

      if (tune) {
        note(toneOf(tune), beat, 0.42, 0.07 * loud, 'sine')
      }

      desk!.beat += 60 / TEMPO
      desk!.count += 1
    }
  }

  for (const event of ['pointerdown', 'keydown']) {
    window.addEventListener(event, wake, { signal: listeners.signal })
  }

  document.addEventListener(
    'visibilitychange',
    () => void (document.hidden ? desk?.context.suspend() : on && desk?.context.resume()),
    { signal: listeners.signal }
  )

  return {
    get on() {
      return on
    },
    toggle() {
      on = !on
      save('sound', on)
      wake()
      desk?.main.gain.setTargetAtTime(on ? LOUD : 0, desk.context.currentTime, 0.05)
    },
    /** One short sound. `force` is 1 for a normal one. */
    play(sign: Sign, force = 1) {
      if (!on || desk?.context.state !== 'running' || force < 0.02) {
        return
      }

      const now = desk.context.currentTime
      const tune = TUNES[sign]

      if (tune) {
        tune.forEach((step, i) => note(toneOf(step), now + i * 0.09, sign === 'win' ? 0.5 : 0.24, 0.16 * force))
      } else {
        signs[sign as keyof typeof signs](Math.min(1.4, force), now)
      }
    },
    /** What sounds all the time. The page calls it in each frame. */
    set({ waltz, motor, ...levels }: Levels) {
      if (!on || desk?.context.state !== 'running') {
        return
      }

      const {
        context: { currentTime },
        noises,
        motor: wave,
        dull,
        power,
      } = desk
      const fast = Math.min(1, (motor?.speed ?? 0) / 40)
      // An electric car sings, and a boat hums.
      const sings = motor?.kind === 'car'

      for (const name of Object.keys(levels) as Noise[]) {
        noises[name].gain.setTargetAtTime(levels[name] * NOISES[name].most, currentTime, 0.25)
      }

      wave.frequency.setTargetAtTime(sings ? 90 + fast * 520 : 42 + fast * 62, currentTime, 0.08)
      dull.frequency.setTargetAtTime(sings ? 500 + fast * 900 : 260 + fast * 420, currentTime, 0.1)
      power.gain.setTargetAtTime(motor ? (sings ? 0.012 + fast * 0.05 : 0.07 + fast * 0.1) : 0, currentTime, 0.12)
      playWaltz(waltz)
    },
    dispose() {
      listeners.abort()
      void desk?.context.close()
      desk = null
    },
  }
}
