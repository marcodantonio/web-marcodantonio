# Local verification and demo

- `npm run demo:local` starts a loopback demo on port 18793. Each launch uses a temporary database. Normal shutdown removes its data. The public demo has local scores and presence. Contact delivery and AI requests are disabled.
- `npm run test:e2e:mobile` selects the phone and tablet profiles.
- `npm run secrets:worker:check` inspects local Worker secret declarations without fetching credentials.
- `npm run audit:architecture` summarizes frontend and Worker boundaries.
- `npm run db:restore:check -- --file /path/to/export.sql --sha256 <digest>` checks the digest before restoring in memory.

## Coverage and accessibility

Run `npm run verify:test` for the full Istanbul report. Each project metric must reach 62%. The Worker and each shared module still require 100%. The browser tests exercise the canvas fallback, scene interactions and map transitions.

Run `npm run verify:local` to include Playwright. The timeline check verifies all three active entries reach full opacity after a language change before Axe measures text contrast.
