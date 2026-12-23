import { NextResponse } from "next/server";
import { type ErrorCode, isLang } from "@/content/i18n";
import { answerPersonAIQuestion } from "@/lib/personai";
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from "@/lib/security";
import { verifyTurnstile } from "@/lib/turnstile";
import { validateString } from "@/lib/validate";

const refuse = (error: ErrorCode, status: number, headers?: HeadersInit) => NextResponse.json({ error }, { status, headers });

export async function POST(request: Request) {
  const { headers } = request;

  try {
    if (!isTrustedOrigin(getRequestOrigin(headers), headers.get("host"))) {
      return refuse("security", 403);
    }

    const { allowed, retryAfterSeconds } = consumeRateLimit(getClientFingerprint(headers), { limit: 8, windowMs: 5 * 60 * 1000 });

    if (!allowed) {
      return refuse("limit", 429, { "Retry-After": String(retryAfterSeconds) });
    }

    const { question, lang, turnstileToken } = (await request.json()) as Record<string, unknown>;

    if (!(await verifyTurnstile(turnstileToken))) {
      return refuse("security", 403);
    }

    if (!validateString(question, 500)) {
      return refuse("invalid", 400);
    }

    return NextResponse.json(await answerPersonAIQuestion(question, isLang(lang) ? lang : "it"));
  } catch (error) {
    console.error("personai: request failed", error);

    return refuse("failed", 500);
  }
}
