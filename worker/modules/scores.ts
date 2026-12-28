import { logFailure } from '../lib/safe-log'
import { type Game, GAMES, isGame, KEPT, readScore, type Score, SHOWN } from '@/features/explore/lib/scores'
import { emptyLimitFailure } from '../lib/rate-limit'
import { consumeRateLimit, getClientFingerprint, isSameOrigin } from '../lib/security'

const answer = (status: number) => new Response(null, { status })
/** The best ones first. With the same result, the older one wins. */
const best = (game: Game) => `ORDER BY value ${GAMES[game].order}, id ASC`

/** The best results of one game. */
export async function readScores({ url }: Request, { VISITS }: Env) {
  const game = new URL(url).searchParams.get('game')

  if (!isGame(game)) {
    return answer(400)
  }

  // A result from an easier version of the game does not count.
  const { least, most } = GAMES[game]

  try {
    const { results } = await VISITS.prepare(
      `SELECT name, value FROM scores WHERE game = ? AND value BETWEEN ? AND ? ${best(game)} LIMIT ?`
    )
      .bind(game, least, most, SHOWN)
      .all<Score>()

    return Response.json({ scores: results }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    logFailure('scores: read failed')

    return answer(503)
  }
}

/** Saves one result, and keeps only the best ones. */
export async function saveScore(request: Request, { VISITS }: Env) {
  const { headers } = request

  if (!isSameOrigin(headers, request.url)) {
    return answer(403)
  }

  const { allowed, retryAfterSeconds } = consumeRateLimit(`scores:${getClientFingerprint(headers)}`, {
    limit: 12,
    windowMs: 5 * 60 * 1000,
  })

  if (!allowed) {
    return emptyLimitFailure(retryAfterSeconds)
  }

  const score = readScore(await request.text())

  if (!score) {
    return answer(400)
  }

  const { game, name, value } = score

  try {
    await VISITS.batch([
      VISITS.prepare('INSERT INTO scores (game, name, value, at) VALUES (?, ?, ?, ?)').bind(
        game,
        name,
        value,
        Date.now()
      ),
      VISITS.prepare(
        `DELETE FROM scores WHERE game = ? AND id NOT IN (SELECT id FROM scores WHERE game = ? ${best(game)} LIMIT ?)`
      ).bind(game, game, KEPT),
    ])
  } catch {
    logFailure('scores: save failed')

    return answer(503)
  }

  return answer(204)
}
