import { type NextRequest, NextResponse } from "next/server";
import { getCloudflareRuntimeEnv } from "@/lib/cloudflare";
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from "@/lib/security";
import { CONSENT_COOKIE, CONSENT_SECONDS, deviceOf, readBatch } from "@/lib/visits";

/** Random code of a browser. Only the server reads it. */
const VISITOR_COOKIE = "visitor";
/** Random code of one visit. It ends after half an hour without events. */
const VISIT_COOKIE = "visit";
const VISIT_SECONDS = 30 * 60;
const KEEP_MS = 365 * 24 * 60 * 60 * 1000;
const COLUMNS = ["at", "visitor", "visit", "kind", "name", "place", "seconds", "page", "lang", "theme", "device", "country", "source"];
const INSERT = `INSERT INTO events (${COLUMNS.join(", ")}) VALUES (${COLUMNS.map(() => "?").join(", ")})`;

const answer = (status: number) => new NextResponse(null, { status });

/** The checks that both methods share. It returns the answer of a refused request. */
function refuse({ headers }: NextRequest): NextResponse | null {
  if (!isTrustedOrigin(getRequestOrigin(headers), headers.get("host"))) {
    return answer(403);
  }

  // Its own count: statistics must not use up the questions of the chat.
  const { allowed } = consumeRateLimit(`visits:${getClientFingerprint(headers)}`, { limit: 60, windowMs: 5 * 60 * 1000 });

  return allowed ? null : answer(429);
}

/** Saves what a visitor saw and clicked. Without a yes in the cookie it saves nothing. */
export async function POST(request: NextRequest) {
  const { headers, cookies } = request;
  const refused = refuse(request);

  if (refused) {
    return refused;
  }

  if (cookies.get(CONSENT_COOKIE)?.value !== "yes") {
    return answer(403);
  }

  const batch = readBatch(await request.text());

  if (!batch) {
    return answer(400);
  }

  const { VISITS } = await getCloudflareRuntimeEnv();

  if (!VISITS) {
    return answer(503);
  }

  const known = cookies.get(VISITOR_COOKIE)?.value;
  const visitor = known ?? crypto.randomUUID();
  const visit = cookies.get(VISIT_COOKIE)?.value ?? crypto.randomUUID();
  const now = Date.now();
  const device = deviceOf(headers.get("user-agent"));
  const country = headers.get("cf-ipcountry") ?? "";
  const { page, lang, theme, source, events } = batch;

  try {
    await VISITS.batch([
      VISITS.prepare("DELETE FROM events WHERE at < ?").bind(now - KEEP_MS),
      ...events.map(({ kind, name, place, seconds }) =>
        VISITS.prepare(INSERT).bind(now, visitor, visit, kind, name, place, seconds, page, lang, theme, device, country, source)),
    ]);
  } catch (error) {
    console.error("visits: save failed", error);

    return answer(503);
  }

  const response = answer(204);
  const options = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" } as const;

  if (!known) {
    response.cookies.set(VISITOR_COOKIE, visitor, { ...options, maxAge: CONSENT_SECONDS });
  }

  response.cookies.set(VISIT_COOKIE, visit, { ...options, maxAge: VISIT_SECONDS });

  return response;
}

/** The visitor changed their mind: their rows and their codes go. */
export async function DELETE(request: NextRequest) {
  const refused = refuse(request);

  if (refused) {
    return refused;
  }

  const visitor = request.cookies.get(VISITOR_COOKIE)?.value;

  if (visitor) {
    const { VISITS } = await getCloudflareRuntimeEnv();

    try {
      await VISITS?.prepare("DELETE FROM events WHERE visitor = ?").bind(visitor).run();
    } catch (error) {
      // The code stays, so the next try can still find the rows.
      console.error("visits: delete failed", error);

      return answer(503);
    }
  }

  const response = answer(204);

  response.cookies.delete(VISITOR_COOKIE);
  response.cookies.delete(VISIT_COOKIE);

  return response;
}
