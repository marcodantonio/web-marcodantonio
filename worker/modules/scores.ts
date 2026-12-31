import { failure, json } from '../lib/http-response'
import { logFailure } from '../lib/safe-log'
import { type Game, GAMES, isGame, KEPT, readScore, type Score, SHOWN } from '@/features/explore/lib/scores'
import { limitFailure } from '../lib/rate-limit-http'
import { consumeRateLimit, getClientFingerprint } from '../lib/memory-rate-limit'
import { matchesOrigin } from '../lib/csrf-origin'

/** The best ones first. With the same result, the older one wins. */
const best = (game: Game) => `ORDER BY value ${GAMES[game].order}, id ASC`

/** The best results of one game. */
export async function readScores({ url }: Request, { DB }: Env) {
  const game = new URL(url).searchParams.get('game')

  if (!isGame(game)) {
    return failure('validation_error', 400)
  }

  // A result from an easier version of the game does not count.
  const { least, most } = GAMES[game]

  try {
    const { results } = await DB.prepare(
      `SELECT name, value FROM scores WHERE game = ? AND value BETWEEN ? AND ? ${best(game)} LIMIT ?`
    )
      .bind(game, least, most, SHOWN)
      .all<Score>()

    return json({ scores: results })
  } catch {
    logFailure('scores: read failed')

    return failure('service_unavailable', 503)
  }
}

/** Saves one result, and keeps only the best ones. */
export async function saveScore(request: Request, { DB }: Env) {
  const { headers } = request

  if (!matchesOrigin(request, new URL(request.url))) {
    return failure('wrong_origin', 403)
  }

  const { allowed, retryAfterSeconds } = consumeRateLimit(`scores:${getClientFingerprint(headers)}`, {
    limit: 12,
    windowMs: 5 * 60 * 1000,
  })

  if (!allowed) {
    return limitFailure(retryAfterSeconds)
  }

  const score = readScore(await request.text())

  if (!score) {
    return failure('validation_error', 400)
  }

  const { game, name, value } = score

  try {
    await DB.batch([
      DB.prepare('INSERT INTO scores (game, name, value, at) VALUES (?, ?, ?, ?)').bind(game, name, value, Date.now()),
      DB.prepare(
        `DELETE FROM scores WHERE game = ? AND id NOT IN (SELECT id FROM scores WHERE game = ? ${best(game)} LIMIT ?)`
      ).bind(game, game, KEPT),
    ])
  } catch {
    logFailure('scores: save failed')

    return failure('service_unavailable', 503)
  }

  return new Response(null, { status: 204 })
}
