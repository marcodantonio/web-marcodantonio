import { fileURLToPath } from "node:url";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

const resolve = { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } };

export default defineConfig({
  test: {
    projects: [
      {
        resolve,
        plugins: [cloudflareTest({ main: "./worker/api.ts", config: true, remoteBindings: false })],
        test: { name: "worker", include: ["tests/api.test.ts"] },
      },
      { resolve, test: { name: "site", include: ["tests/*.test.{js,ts}"], exclude: ["tests/api.test.ts"] } },
    ],
  },
});
