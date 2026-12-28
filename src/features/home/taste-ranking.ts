/** How much each item matches music, travel, food and sport. */
const WEIGHTS = [
  [1, 0.2, 0, 0],
  [0.2, 1, 0.5, 0],
  [0, 0.2, 1, 0],
  [0, 0.8, 0.1, 1],
  [0.6, 0.3, 0.9, 0],
]

const scoreOf = (id: number, liked: readonly number[]) =>
  liked.reduce((sum, tag) => sum + (WEIGHTS[id]?.[tag] ?? 0), 0) / Math.max(1, liked.length)

/** Initial order and subsequent selections use the same tie breaker. */
export function ranking(liked: readonly number[]) {
  return WEIGHTS.map((_, id) => ({ id, score: scoreOf(id, liked) })).sort((a, b) => b.score - a.score || a.id - b.id)
}
