import { type NextRequest, NextResponse } from "next/server";
import { getCloudflareRuntimeEnv } from "@/lib/cloudflare";
import { type Game, GAMES, isGame, KEPT, readScore, type Score, SHOWN } from "@/lib/explore/scores";
import { consumeRateLimit, getClientFingerprint, isSameOrigin } from "@/lib/security";

const answer = (status: number) => new NextResponse(null, { status });
/** The best ones first. With the same result, the older one wins. */
const best = (game: Game) => `ORDER BY value ${GAMES[game].order}, id ASC`;

/** The best results of one game. */
export async function GET({ nextUrl }: NextRequest) {
  const game = nextUrl.searchParams.get("game");

  if (!isGame(game)) {
    return answer(400);
  }

  // The scores share the database of the visits.
  const { VISITS } = await getCloudflareRuntimeEnv();

  if (!VISITS) {
    return answer(503);
  }

  // A result from an easier version of the game does not count.
  const { least, most } = GAMES[game];

  try {
    const { results } = await VISITS.prepare(`SELECT name, value FROM scores WHERE game = ? AND value BETWEEN ? AND ? ${best(game)} LIMIT ?`).bind(game, least, most, SHOWN).all<Score>();

    return NextResponse.json({ scores: results }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("scores: read failed", error);

    return answer(503);
  }
}

/** Saves one result, and keeps only the best ones. */
export async function POST(request: NextRequest) {
  const { headers } = request;

  if (!isSameOrigin(headers)) {
    return answer(403);
  }

  if (!consumeRateLimit(`scores:${getClientFingerprint(headers)}`, { limit: 12, windowMs: 5 * 60 * 1000 }).allowed) {
    return answer(429);
  }

  const score = readScore(await request.text());

  if (!score) {
    return answer(400);
  }

  const { VISITS } = await getCloudflareRuntimeEnv();

  if (!VISITS) {
    return answer(503);
  }

  const { game, name, value } = score;

  try {
    await VISITS.batch([
      VISITS.prepare("INSERT INTO scores (game, name, value, at) VALUES (?, ?, ?, ?)").bind(game, name, value, Date.now()),
      VISITS.prepare(`DELETE FROM scores WHERE game = ? AND id NOT IN (SELECT id FROM scores WHERE game = ? ${best(game)} LIMIT ?)`).bind(game, game, KEPT),
    ]);
  } catch (error) {
    console.error("scores: save failed", error);

    return answer(503);
  }

  return answer(204);
}
