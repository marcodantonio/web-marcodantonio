/** The clocks of the map: day and night, rain and the volcano. No Three.js, so Node can test it. */

/** Seconds of each part of a day. */
export const DAY = { day: 200, dusk: 36, night: 130, dawn: 30 }
const WHOLE = DAY.day + DAY.dusk + DAY.night + DAY.dawn
/** Where the clock starts: some time before the sunset, or in the first part of the night. */
export const START = { light: 130, dark: 276 }
/** Seconds since the visitor came: the first rain, how long it stays, and how often it comes. */
export const RAIN = { first: 100, lasts: 55, every: 260 }
/** Seconds that the clouds need to come and to go. */
const FADE = 7
/** The same for the volcano. */
export const ERUPTION = { first: 45, lasts: 16, every: 170 }

const soft = (part: number) => {
  const inside = Math.min(1, Math.max(0, part))

  return inside * inside * (3 - 2 * inside)
}

/** `night` and `dusk` go from 0 to 1. The sky is red in the middle of a change. */
export function skyAt(seconds: number) {
  const now = seconds % WHOLE
  const evening = (now - DAY.day) / DAY.dusk
  const morning = (now - DAY.day - DAY.dusk - DAY.night) / DAY.dawn
  const change = morning > 0 ? morning : evening

  return {
    night: soft(evening * 1.5 - 0.5) - soft(morning * 1.5),
    dusk: change > 0 && change < 1 ? Math.sin(change * Math.PI) : 0,
  }
}

/** Seconds since something that comes again and again began, or null. */
function sinceIn(seconds: number, { first, lasts, every }: typeof RAIN) {
  const now = (seconds - first) % every

  return seconds >= first && now < lasts ? now : null
}

/** From 0 to 1. Every second rain is a storm with lightning, and the first one too. */
export function rainAt(seconds: number) {
  const now = sinceIn(seconds, RAIN)

  return {
    rain: now === null ? 0 : soft(Math.min(now, RAIN.lasts - now) / FADE),
    storm: now !== null && Math.floor((seconds - RAIN.first) / RAIN.every) % 2 === 0,
  }
}

/** Seconds since the volcano began to throw stones, or null. */
export const eruptionAt = (seconds: number) => sinceIn(seconds, ERUPTION)
