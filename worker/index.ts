// @ts-ignore: the build of the site makes this file.
import site from "../.open-next/worker.js";
import { CROWD_PATH } from "../lib/explore/steps";
import { consumeRateLimit, getClientFingerprint, isSameOrigin } from "../lib/security";

export { Crowd } from "./crowd";

const answer = (status: number) => new Response(null, { status });

/** The site, and the one address that Next.js cannot serve: the live connection of the map. */
const worker = {
  async fetch(request, env, context): Promise<Response> {
    if (new URL(request.url).pathname !== CROWD_PATH) {
      return site.fetch(request, env, context);
    }

    const { headers } = request;

    if (headers.get("upgrade") !== "websocket") {
      return answer(426);
    }

    if (!isSameOrigin(headers)) {
      return answer(403);
    }

    if (!consumeRateLimit(`crowd:${getClientFingerprint(headers)}`, { limit: 20, windowMs: 60 * 1000 }).allowed) {
      return answer(429);
    }

    return env.CROWD.getByName("map").fetch(request);
  },
} satisfies ExportedHandler<CloudflareEnv>;

export default worker;
