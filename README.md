# web-marcodantonio

One-page portfolio of Marco D'Antonio. One 3D body of blocks changes shape and color through the page. Built with Astro, TypeScript, Three.js, GSAP, Lenis and Cloudflare Workers AI.

## What is in this repo

- A single scroll through Marco's work as a full-stack developer and AI engineer. Chapter links use anchors.
- Italian on `/` and English on `/en`.
- One persistent WebGL stage with a shore ribbon, portrait, project worlds, timeline, tech machines, planet and word.
- Auto, light and dark themes with colors for each chapter. The site supports reduced motion and browsers without WebGL.
- A live chat about Marco's background at `/api/personai`.
- Contact mail through Cloudflare's `EMAIL` binding and localized notifications through native live regions.
- [Visit statistics](./docs/STATISTICS.md) in D1 after consent. Visitors can withdraw consent from the footer.
- A Cloudflare Worker with separate rate limits for public requests and contact submissions.

## Browser behavior

Astro renders the initial chapters, controls and localized 404 content as HTML.
The portfolio and map also carry inert HTML templates for the other scene and
language. The browser activates one scene at a time. Switching language keeps
the canvas, chat transcript and form controls in place.

The entry point is [site.ts](src/layouts/site.ts). Each scene has an
AbortController for its handlers. Leaving a scene releases its 3D engine,
observers and form widgets. The page keeps the consent tracker and transition
canvas. Lenis runs on the GSAP ticker only when motion is enabled.

## Folders

This repository keeps the code for each topic together.

- `src/pages/`: one file for each address. `src/layouts/`: the frame of a page.
- `src/features/<topic>/`: all the interface of a topic.
- `src/components/`: shared Astro markup and native browser controls.
- `src/i18n/` contains the Italian and English i18next resources used in Astro templates, browser scripts and the Worker. `src/lib/`: code without interface. `src/styles/`: global CSS.
- Astro routes Italian under `/it` and English under `/en` from `src/pages/[lang]/`. Use `getRelativeLocaleUrl` for links in Astro components.
- `worker/modules/<topic>`: all the server code of a topic. One file while it is small, a folder when it grows.
- `worker/lib/`: server code that every topic uses.
- File names are lowercase with hyphens.

## Main commands

Use the Node version in `.nvmrc` and npm 12.2.3 as recorded in `.npm-version`.
Run `npm ci` in this folder.

```bash
npm run dev -- --port 3000  # Apply local D1 migrations and start the site on port 3000
npm run dev:chat            # Use the online chat model with a Cloudflare login
npm run db:migrate:local    # Apply local D1 migrations (also npm run database)
npm run stats -- --local    # Read local visits. Without a flag, stats reads remote D1
npm run format              # Format the code
npm run lint                # Generate types, run ESLint and check formatting.
npm run typecheck           # Generate types and check the tools, site, Worker and tests.
npm run typecheck:tests     # Check Vitest and Playwright types after npm run typegen.
npm test                    # Run Vitest without coverage
npm run test:coverage       # Run Vitest with Istanbul thresholds for the project and the Worker
npm run build               # Build for production
npm run check               # Run the checks below through the Worker dry run
npm run test:e2e            # Run Playwright on the last build in Google Chrome
npm run verify:local        # Run check, then the critical browser journeys
```

`npm run verify:docs` runs `scripts/ci/check-docs.mjs` to check local links,
anchors and npm script names in current guides. It also checks staged and
unstaged diffs for whitespace errors.
`npm run test:coverage` and `npm run verify:test` use the same
`scripts/ci/coverage-runner.mjs`. The runner reads suite definitions from
`scripts/ci/coverage-policy.json` and isolates each run's Istanbul reports.
The full suite enforces separate project and Worker floors for statements,
branches, functions and lines. Raise them to the whole percentages sustained by
complete runs. The local project check compares them with the published policy
on `origin/main` when available. Each module in `config/shared-coverage.ts`
still requires 100% on all four metrics.
`verify:test` also runs the checks listed in the policy.

`npm run check` validates the stack, scans tracked files for secrets and runs `npm run verify:docs`.
It runs `npm run test:tooling` and needs registry access for `npm audit`.
It checks outbound requests and Cloudflare settings, then checks formatting and generates types once.
It runs `lint:code`, `typecheck:code` and `typecheck:tests` before the build.
It limits each uncompressed client JS file to 500,000 bytes, checks coverage and tests the prebuilt Worker with a dry run.

### Browser tests

Playwright tests phone and desktop layouts. The axe checks cover light and dark themes in Italian and English, including the forms and map.
The `staticPage` fixture reads HTML with scripts and network requests disabled.
The `visitMethods` fixture records calls to `/api/visits` without writing to D1.

`npm run verify:local` builds the site as part of `check`, then runs `npm run test:e2e:release` for consent, languages, forms, phone and complete journeys. After visual, motion or image changes, run `npm run test:e2e` for the full browser suite. When running Playwright separately, build first, even for one test file.

```bash
npm run build
npm run test:e2e -- tests/e2e/stage.spec.ts
```

Playwright starts `scripts/ci/preview.mjs` on `127.0.0.1`. It serves the Worker and static assets from the last build.
The preview skips `.env` and `.dev.vars` (`envDir: false`), disables remote bindings (`remoteBindings: false`) and keeps its state in memory (`persistState: false`). It leaves local D1 untouched.

### Stack and D1 checks

ESLint runs all nine recommended `import-x` rules on TypeScript files.
The tooling tests cover self-imports, missing stylesheets and invalid
virtual module names. Use `npm run test:tooling` to check the rules locally.

Install scripts are restricted to reviewed versions of `esbuild` and `workerd`.
When updating dependencies, run `npm install-scripts ls` and inspect new scripts
before updating `allowScripts`. Use `npm run typecheck:tooling` for the strict
TypeScript check of the common tools.

`npm run stack:check` checks the scripts, exact package versions and lockfile here. Other checkouts are optional.
Pass web project folders to compare `.nvmrc`, versions of shared direct dependencies, `.npmrc` and common scripts and tests.

Each local check also inspects module paths and named exports. With all four
repositories side by side, pass the other three for a strict comparison. A missing
checkout fails the command.
The comparison reads peer sources without executing them. Run `npm run test:tooling`
in each project for the behavior cases in `scripts/ci/web-behavior.test.mjs`.

```bash
npm run stack:check -- ../web-aircheck ../web-ameliepetrillo ../web-audio/web
```

Exporting production D1 requires `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in the environment with Cloudflare export access.
Create a directory you own with mode `0700` outside any repository. Replace `/absolute/private` with its absolute path without symlinks.

```bash
npm run db:backup -- --target production --out-dir /absolute/private
```

The script checks the temporary SQL export offline before saving the final file with mode `0600`. To repeat the check, run `npm run db:restore:check -- --file /absolute/private/export.sql` with the actual path of a trusted export. SQLite loads it in memory, checks integrity and foreign keys, then compares the schema with `migrations/`.
This leaves local and remote D1 untouched.

Preview local retention for the selected D1 database and target.

```bash
npm run db:prune -- --target production --out-dir /absolute/private --days 30
```

Only private SQL exports matching the naming and permission rules of
`db:backup` qualify. The newest qualifying backup is always kept. Both the
timestamp in the filename and the last modification must be older than 30 days.
To permanently delete eligible local files, repeat the command with
`--apply --confirm PRUNE_LOCAL_BACKUPS`. This leaves remote D1 untouched.

## Release

The web-marcodantonio Worker owns Crowd. Invocation logging, persistent logs and traces are disabled. Cloudflare redacts query strings.

Create a branch from `main`, push it and open a pull request to `main`. A squash merge triggers the release.

- When a push includes commits, the pre-push hook runs `npm run verify:local` and passes the outgoing commits to the secret scan.
- The commit-msg hook accepts only Conventional Commits.

`npm run deploy:check` validates Cloudflare configuration only. For a manual production release, run `npm run deploy -- --target production`. Cloudflare Workers Builds runs `npm run deploy` with production as the default target. GitHub shows the commit check. The Worker's Builds tab in Cloudflare has the log.

`scripts/ci/deploy.mjs` runs the following steps.

1. Refresh the chat's CV text from the English sources at the revision that published the PDF. See [PersonAI](docs/PERSONAI.md#knowledge-sources) for offline behavior.
2. Apply pending D1 migrations to the online database.
3. Build and publish the Worker.
4. Check status and title for `/en` (200) and `/en/no-such-page` (404) on each host in `worker/lib/hosts.ts`.

A host is unverified if both paths return 403 on the first attempt. At least one host must pass both checks. Other failures block the release check.

For a local build only, `npm run deploy -- --dry-run` skips the CV sync, D1 migrations, publication and live checks.

Secrets:

- GitHub has none. The build token `Cloudflare Worker for GitHub` is in Cloudflare. Besides its default rights it needs D1 Edit, Queues Edit and Zone Read.
- For Turnstile, replace `NAME` with `TURNSTILE_SECRET_KEY` and enter the value at the prompt.

  ```bash
  npx cf workers secrets update NAME --worker web-marcodantonio --type secret_text
  ```

- Local values are in `.dev.vars`, which Git ignores. Copy `.dev.vars.sample` to start.

Rollback:

```bash
npx cf workers deployments list --worker web-marcodantonio
npx cf workers deployments create --worker web-marcodantonio --strategy percentage --versions '[{"version_id":"ID","percentage":100}]'
```

A rollback does not undo migrations.

## Addresses

- The main address for search engines is `marcodantonio.it`.
- The Turnstile widget on Cloudflare must list both domains, or the chat and the contact form fail there.
- The server chooses the language only on `/`: first the cookie `lang`, then the language of the browser. A browser that does not prefer Italian goes to `/en`.

## Core sections (anchor nav)

- `#about` - bio with the portrait in blocks.
- `#projects` - five projects, one small world for each.
- `#experience` - work and studies on one timeline.
- `#skills` - one machine for each category, one part for each skill.
- `#ask` - personAI chat.
- `#contact` - email form and social links.
- `/en` - English version of the full page.
- `/api/personai` - backend for the live chat.

## Docs

- [AGENTS.md](./AGENTS.md) - Agent setup & environment.
- [CLAUDE.md](./CLAUDE.md) - Claude Code instructions.
- [docs/INDEX.md](./docs/INDEX.md) - Full doc index.
- [docs/CODEBASE.md](./docs/CODEBASE.md) - Architecture & file map.
- [docs/DESIGN-SYSTEM.md](./docs/DESIGN-SYSTEM.md) - Design tokens & reusable patterns.
- [docs/COMPONENTS.md](./docs/COMPONENTS.md) - Component catalog & usage.
- [docs/ANIMATION-GUIDE.md](./docs/ANIMATION-GUIDE.md) - Motion patterns, GSAP/ScrollTrigger, Lenis.
- [docs/I18N-GUIDE.md](./docs/I18N-GUIDE.md) - Internationalization setup.
- [docs/PERSONAI.md](./docs/PERSONAI.md) - personAI backend & knowledge base.
- [docs/OPTIMIZATION.md](./docs/OPTIMIZATION.md) - Performance & bundle tips.
- [docs/STATISTICS.md](./docs/STATISTICS.md) - Consent and local or remote visit reports.
- [docs/WORKLOG.md](./docs/WORKLOG.md) - Recent work & changes.

## Local email and D1 inspection

The contact form and Cloudflare EMAIL restrictions share the fixed sender and recipient from `src/site-identity.ts`. Both addresses use the canonical hostname, independent of request headers. The visitor's address is only used for replies. Remove obsolete CONTACT_FROM_EMAIL overrides from local configuration.
Production has no plain runtime variables. TURNSTILE_SECRET_KEY verifies challenges for chat and contact. The contact form uses Cloudflare Email exclusively. The release check rejects a declared RESEND_API_KEY binding. Confirm the deployed secret names separately because Workers Builds can inherit undeclared secrets.
MAIL_INBOX_DEV and MAIL_INBOX_TOKEN are development-only bindings for loopback capture.
A nonblank Cloudflare `messageId` indicates provider acceptance. Delivery is a separate step.

`npm run dev` starts the [local mailbox](http://127.0.0.1:8027) and captures up to 50 messages in memory. A simulated receipt does not confirm delivery.

The combined launcher creates its own temporary credential. For separate processes, set the same temporary MAIL_INBOX_TOKEN in both local environments. Then start `npm run mail:inbox` and
`npm run dev:worker:inbox`. Keep this value out of version control.

`npm run d1:preflight -- --target production --env production` reads the remote database identity, schema, migration history and recovery bookmark. Run it explicitly and keep the output private. It does not apply migrations.

## Local API contract

Run `npm run openapi:check` in the web project to validate the Worker contract
and generate `tmp/openapi/openapi.json`. Run `npm run api:contracts:check` to
also check the public discovery links. Keep the complete contract local.
The public linkset only advertises the intended public resources.

## Web behavior and local verification

The root document uses the language cookie, then the browser language preferences and the configured site language. Only campaign parameters pass through the redirect. An explicit HEAD route takes precedence. Otherwise the selected GET handler produces the headers and the Worker discards the body.

Use `npm run build` for the verification profile and `npm run build:production` for an explicit production build. The local mailbox uses the fixed loopback endpoint in `worker/lib/inbox-site.ts`. A simulated receipt only confirms local capture.

Astro owns the language prefix in `src/pages/[lang]`. Keep API, webhook and OAuth callback addresses independent of page links. The HTML middleware preserves explicit language headers. The Worker removes error responses from caches and strips HEAD bodies while preserving status, cookies and retry headers. Static assets can bypass the Worker.

Use `npm run stack:check` for the local dependency contract and add the directories of the other sites to compare them. Run `npm run cloudflare:config:check` and `npm run openapi:check` for the deployment and API contracts. Use `npm run verify:local` for the full local suite. A local result does not establish deployment or provider acceptance.

Run `npm run stats:generate` after changing public visit labels to regenerate `scripts/visits-report.sql` locally.

## Local contract changes

The D1 preflight rejects a partial schema or a migration ledger that differs from the checked-in baseline.
Inspect the local emulator separately from remote release targets.

## Astro import diagnostics

Run `npm run imports:check` with a current local TokenSave index to compare its
full report against the Astro parser. Missing stylesheets, unused bindings,
unmatched entries and lint diagnostics remain visible. This optional diagnostic
uses the Git checkout root, including when the web app lives in a subdirectory.

## Local test feedback

Use `npm run test:changed` for uncommitted changes or `npm run test:changed -- origin/main` for a branch diff. Vitest selects related tests using the dependency graph. Run the relevant browser spec explicitly for UI changes. Generated bundles, configuration and dynamic imports can escape dependency selection, so a focused run never qualifies a release. The pre-push hook runs `npm run verify:local` on the committed candidate, including coverage and Playwright. Avoid running that full sequence twice on the same candidate.
