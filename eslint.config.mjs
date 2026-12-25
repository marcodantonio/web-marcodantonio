import nextVitals from "eslint-config-next/core-web-vitals";
import { version } from "react";

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      ".open-next/**",
      ".wrangler/**",
      ".claude/worktrees/**",
      "cloudflare-env.d.ts",
    ],
  },
  ...nextVitals,
  // The automatic detection of eslint-plugin-react calls an API that ESLint 10 removed.
  { settings: { react: { version } } },
];

export default eslintConfig;
