import type { Puffs } from '@/features/explore/lib/puffs'

const FIRE = ['#fff3c4', '#ffc21a', '#ff7a1a', '#f0383e']
const SMOKE = ['#3a3f52', '#5d5a6b', '#8b93a8']
const SCRAP = ['#ffffff', '#c9d6e6', '#1b2338', '#f0383e']
/** Seconds after the crash when something explodes again. */
const BLASTS = [0, 0.14, 0.32, 0.55]
/** Seconds of smoke. */
const SMOKES = 1.4

type Spot = { x: number; y: number; z: number }

/** Fire, smoke and pieces of a car, between two moments after the crash. Returns how hard the ground shakes. */
export function explode(puffs: Puffs, { x, y, z }: Spot, before: number, now: number): number {
  const blasts = BLASTS.filter((moment) => moment >= before && moment < now)

  for (const moment of blasts) {
    const near = { x: x + (Math.random() - 0.5) * 2.5, y: y + 0.8, z: z + (Math.random() - 0.5) * 2.5 }
    const first = moment === 0

    puffs.burst({
      ...near,
      colors: FIRE,
      count: first ? 60 : 22,
      speed: first ? 10 : 6,
      up: first ? 11 : 8,
      size: first ? 1.1 : 0.7,
      seconds: 0.8,
      falls: false,
    })
    puffs.burst({ ...near, colors: SCRAP, count: first ? 46 : 12, speed: 15, up: 17, size: 0.42, seconds: 1.8 })
  }

  if (now < SMOKES && Math.random() < 0.7) {
    smoke(puffs, { x, y: y + 1, z }, 1.2)
  }

  return blasts.length ? (blasts[0] === 0 ? 3 : 1.2) : 0
}

/** One dark cloud that goes up. */
export function smoke(puffs: Puffs, spot: Spot, size: number) {
  puffs.burst({ ...spot, colors: SMOKE, count: 1, speed: 1.4, up: 6, size, seconds: 1.6, falls: false })
}
