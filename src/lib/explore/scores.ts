/** The shared lists of the best results. The page and the server use the same rules. */

/** For each game: the values that a real visitor can reach, and if less is better. Race: milliseconds. Dance: rounds. */
export const GAMES = {
  race: { least: 35_000, most: 600_000, order: 'ASC' },
  dance: { least: 1, most: 99, order: 'DESC' },
} as const
export type Game = keyof typeof GAMES
export type Score = { name: string; value: number }

/** Lines on the page, and lines that the server keeps for each game. */
export const SHOWN = 8
export const KEPT = 100
/** Three letters or numbers, like in an arcade. So nobody writes a full name or a sentence. */
export const NAME = /^[A-Z0-9]{3}$/
const RUDE = ['ASS', 'KKK', 'FUC', 'FUK', 'SEX', 'TIT', 'FAG', 'CUM', 'NAZ', 'CUL', 'FIG', 'NIG', 'DIO', '666']

export const isGame = (value: unknown): value is Game => typeof value === 'string' && Object.hasOwn(GAMES, value)

/** The score in a request, or null when something is wrong. */
export function readScore(text: string): (Score & { game: Game }) | null {
  let body: Partial<Record<'game' | 'name' | 'value', unknown>> | null

  try {
    body = JSON.parse(text)
  } catch {
    return null
  }

  const { game, name, value } = body ?? {}

  if (
    !isGame(game) ||
    typeof name !== 'string' ||
    !NAME.test(name) ||
    RUDE.includes(name) ||
    !Number.isInteger(value)
  ) {
    return null
  }

  const { least, most } = GAMES[game]
  const number = value as number

  return number >= least && number <= most ? { game, name, value: number } : null
}

/** 83456 becomes 1:23.45. */
export function timeOf(ms: number) {
  const cents = Math.floor(ms / 10)
  const two = (value: number) => String(value).padStart(2, '0')

  return `${Math.floor(cents / 6000)}:${two(Math.floor(cents / 100) % 60)}.${two(cents % 100)}`
}
