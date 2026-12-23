import { getCloudflareContext } from "@opennextjs/cloudflare";

export type WorkersAIResult = unknown;

export async function getCloudflareRuntimeEnv() {
  try {
    // Works in production on CF Workers and in Next.js dev with
    // initOpenNextCloudflareForDev + experimental.remoteBindings.
    const { env } = await getCloudflareContext({ async: true });
    const e = env as unknown as Record<string, unknown>;
    return {
      AI: e.AI as { run: (...args: unknown[]) => Promise<unknown> } | undefined,
      VISITS: e.VISITS as D1Database | undefined,
    };
  } catch {
    // Outside CF/OpenNext context (plain next dev without remoteBindings).
    return { AI: undefined, VISITS: undefined };
  }
}

export function readWorkersAIResponse(result: WorkersAIResult) {
  if (typeof result === "string") return result;
  const r = result as Record<string, unknown>;
  // Newer models answer in the OpenAI chat format.
  const choices = r?.choices as Array<{ message?: { content?: unknown } }> | undefined;
  if (typeof choices?.[0]?.message?.content === "string") return choices[0].message.content;
  if (r?.response && typeof r.response === "object") {
    return JSON.stringify(r.response);
  }
  if (Array.isArray(r?.output)) {
    return (r.output as Array<Record<string, unknown>>)
      .map((o) => o.content ?? "")
      .join("\n");
  }
  if (typeof r?.response === "string") return r.response;
  return String(result ?? "");
}
