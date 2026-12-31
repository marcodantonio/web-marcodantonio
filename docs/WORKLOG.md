# Worklog

## Native scroll and browser animations

GSAP and Lenis are gone. The browser owns the wheel and the glide between two chapters, so that glide is shorter than before. The chapter titles, the name, the detector and the language change keep their effect with the Web Animations API, CSS transitions and one small frame loop.

## Common HTTP contracts

The visits endpoint, the Turnstile check and the last error handler now give the same answers as the other sites. Visit errors have a JSON code. A Turnstile outage returns `503 service_unavailable` and no longer looks like a refused proof. An unexpected API error returns `500 internal_error` in place of `503 failed`, so the contact form says that the delivery is uncertain. The Worker ignores visit identifiers that it did not issue. No table, cookie name or path changed.

## Native portfolio and map

Astro renders the shell, chapters, map panels and localized missing page. TypeScript binds scene controls, forms, Turnstile, scores and camera dialogs. The document owns consent and the descent animation. The dependency manifest and lockfile no longer require a React renderer. Test fixtures now use native elements and the catalog API. Verify the built pages separately for keyboard focus, motion changes, WebGL fallback and scene transitions.

## Map instructions in Astro

Both portfolio entries provide Italian and English instructions for the map. Only the instruction slot changes with the language. The native popover, close button and consent controls remain mounted.

## Static contact links and missing pages

Astro renders the contact links for both scene entries and the localized 404 chapters. React keeps the canvas, language selection and contact form. Slot wrappers preserve print spacing and link animation through the site stylesheet. Only static review was requested.

## Portfolio behavior checks

Separate the Fetch adapter from the router entry point. Exercise routing, HTTP policy, translated catalogs, delivery failures, theme and consent through site fixtures. Check the built site with the local browser journey before publishing.

## Private Worker replies and chat validation

Use the same storage policy for JSON and rate limit failures. Router-generated 405 replies retain Allow and forbid caching. Exercise explicit invalid origins and malformed model output through the local chat route with simulated Turnstile and Workers AI. Raise the project statement floor to 63% after measuring the full suite.

## Retire the unused Resend binding

Omit RESEND_API_KEY only from new versions. Keep TURNSTILE_SECRET_KEY and the restricted EMAIL binding. The last deployed version with both secrets is 0de29a33-be09-4a15-b1a9-d24da9e26970. While retained and eligible, it can serve traffic again using the [rollback procedure](../README.md#release). Cloudflare also supports [inheriting a secret from a specific version](https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/). Version retention is finite and does not provide a permanent backup.

## Fixed portfolio identity

Share the public name, canonical hostname and mail addresses across the site and Worker configuration. Load only the public identity module in Vite development. Reject the obsolete sender binding at release and ignore stale overrides during delivery. Keep both production secrets and the existing logging policy.

## Production Worker alignment

Point deployment and Crowd at the existing web-marcodantonio Worker. Release checks reject another Crowd target and persistent observability. Preserve both remote secrets, including the unused RESEND_API_KEY for rollback.

## Portfolio browser coverage

Raised the four project coverage floors to 62%. Added checks for scene rendering and cleanup, map navigation, visitor interactions, request defaults, route mounting and sender validation. The consent fixture now uses the current language field and panel markup. The timeline test checks the final opacity before running Axe.

## Common web behavior

Error views are in `src/features/errors` and the page frame is in `src/layouts`. The Worker exposes common error fields and uses shared method selection. New local cases cover route handling and the consent journey. Execution is pending.

## Local alignment

The development and browser defaults are 3000 and 8793. The web tooling checks the local API contract and site-specific language and routing policies. Test execution is pending.

## Local web contracts and behavioral checks

Move the visit client to `src/lib/visits.ts` and isolate payload parsing in
`src/lib/visit-batch.ts`. Align middleware, UI, mail, rate limits and delivery
tools. The workspace check compares independent copies. Browser cases exercise
theme and consent changes, including revocation from another tab.

## 2026-12-28 (Local web verification)

Guard the Turnstile development flag so Node can load the site configuration.
The Astro and font tooling tests pass without Vite.
Separate visit submission and deletion in the browser adapter. Both use
`/api/visits` and preserve the client's keepalive and referrer settings.
Keep explicit locale paths in Astro middleware and allow keyboard focus on
the contact submit button before hydration. Submission still requires Turnstile.
Test both batches on page exit and observe the language change before paint.
Allow up to one minute for each of the three exhaustive map traversal tests.
Exercise rejected cache writes, failed stream cancellation, credential variants
and propagation of health and CV errors with local mocks.

## 2026-12-28 (Local audit changes)

Apply 0003_contact_delivery.sql before releasing contact deduplication.
Verify uncertain delivery, language changes, keyboard navigation and reduced
motion on mobile. The Worker schedules a daily cleanup at 03:17 UTC using
the same 365-day cutoff as incoming visits. No tests or deployment.

The pre-push hook requires a clean working tree and one outgoing commit
tip matching HEAD before and after verification. Deletions alone skip verification.
Visit tracking retries pending deletions on reload when local storage is available
and splits full batches to preserve viewing time.

## 2026-12-28 (Projects and contact)

Server rendering in Astro supplies both translations of the project list and initial ranking.
The browser keeps choices when switching languages. Check scrolling,
reduced motion and the order after switching. Browser and Worker share
contact constraints. The Worker rejects duplicate fields. No tests or release.

## 2026-12-28 (Localized hero and timeline)

Astro supplies the hero links and timeline markup in both languages.
React retains the active timeline position and language switch. Check
scrolling, reduced motion and switching language mid-scroll before release.
Local changes only. Tests have not run.

## 2026-12-28 (Home content)

Astro renders lettering, biography and skills. Interactive motion and map
components remain in React. The adapter owns hashed asset cache headers.
Check navigation, HEAD responses and animations before release. Local edits
only. Tests have not run.

## 2026-12-28 (Static Astro layout)

Privacy and the API catalog now use a static Astro layout without React
hydration. Cross-page links opt into tap prefetch. The static and interactive
layouts reuse the scroll engine. GSAP and Lenis remain installed. Exclude
partial PDFs from the CV cache. Verify language navigation, print, consent,
reduced motion and cache behavior before release. No tests or deployment.

## 2026-12-28 (Static content)

Both privacy translations render in Astro. The API catalog and privacy page use
one React shell implementation. Check the language switch, print layout and
invalid CV cache entries before publishing. The Astro configuration rejects
duplicate prerendered URLs. No tests or release for this change.

## 2026-12-27 (Astro assets and native hooks)

- Moved portrait markup into Astro and generated responsive map variants. Keep public image URLs and scene textures stable when refreshing their sources.
- Switched to local fonts, SVGs, native Git hooks and `astro/zod`. The browser loads the other language on demand. Kept GSAP, Lenis and Three.js.
- Limited CV caching to anonymous requests after the rate limit. Form, cache and asset regressions await local execution.

## 2026-12-27 (Astro and Worker alignment)

- Marked static routes in Astro, kept the existing React islands, and consolidated the theme, form controls and consent handling.
- Moved local startup and mailbox cleanup to the Astro development process. Local D1 setup runs without mailbox credentials.
- Added local OpenAPI generation, input validation with Zod, Worker tests and mobile and desktop accessibility cases. Browser tests, contract generation, builds and restore checks remain pending.

## 2026-12-27 (Shared controls)

- Updated the shared dependency and control comparison for native CSS. The site and animation dependencies are unchanged. No tests ran.

## 2026-12-27 (Explore movement and coverage)

- Added movement, vehicle and collision cases for Explore and checks for adaptive rendering resolution.
- Set overall and Worker coverage targets to 100%. The new cases and thresholds have not run.

## 2026-12-27 (Shared modules and CV sources)

- Switched PersonAI from PDF parsing to the versioned English curriculum sources. Kept PDF downloads, GSAP and Lenis.
- Extended full coverage requirements from 5 modules to 34. Added cases for browser storage, consent, notification lifetimes and offline CV refresh.
- No tests, build, live refresh or release performed.

## 2026-12-27 (Navigation and PersonAI)

- Shared path matching, input validation, browser history and theme symbols with the other sites.
- Added cases for navigation, Worker dispatch and CV extraction. Kept GSAP, Lenis and PDF support.
- Added coverage requirements for five common modules. The new tests and release checks have not run.

## 2026-12-27 (Browser coverage)

- Added tests for consent, visit collection, theme changes, widget loading and map pixels.
- Isolated the palette renderer and reused shared input validation. The tests have not run.


## 2026-12-27 (Local web changes)

- Aligned Turnstile actions, rate limit outcomes, mail failures, language selection and visit reports.
- Added Chrome component coverage for notifications and checks for UI imports, Worker access and the API catalog.
- Kept the portfolio animations and PDF reader. Tests and deployment are pending.

## 2026-12-27 (Contact and visit statistics)

- Switched contact mail to Cloudflare's `EMAIL` binding and replaced Sonner with native live regions. The local inbox simulates receipts.
- Added Cloudflare rate limits alongside the per-isolate counters. Consent tests can record visit requests without writing to D1.
- Shared Astro and browser test defaults. Kept GSAP and Lenis.

## 2026-12-26 (Web adapters)

- Assigned mailbox port 8027. Shared the Resend request builder and the rate-limit counter. Kept GSAP, Lenis and PDF extraction. Runtime checks deferred.

## 2026-12-26 (Local alignment)

- Shared Astro defaults, sitemap, catalog, theme, inbox and D1 inspection. No runtime tests or deployment.

## 2026-12-26 (Shared configuration)

- ESLint, TypeScript, coverage and browser fixtures now use common defaults. The portfolio keeps its renderer, GSAP and Lenis.
- Run `npm run d1:preflight:local -- --target production` to validate the configured database binding offline. The check does not query D1.

## 2026-12-26 (Worker and local checks)

- Explore requests now share timeout handling. The Worker uses common helpers for HTTP security, health checks and sanitized error logs.
- Added documentation checks, one coverage runner for the site and Worker, and a [preview of local D1 backup cleanup](../README.md#stack-and-d1-checks).

## 2026-12-26 (forms and web tooling)

- Contact feedback uses a Sonner adapter. Each i18next lookup keeps its selected language. Both forms use the same Turnstile request builder. The Worker separates rate limit decisions, API errors and Resend receipt checks.
- Added shared Vitest and Playwright settings, a reusable axe helper and tests for feedback, email receipts, rate limits and Turnstile requests.
- Documented the development port, local migrations, configuration check, production target and D1 export and offline checks in the [README](../README.md).

## 2026-12-26 (local checks and web stack)

- Italian and English site text now comes from i18next. Changing language keeps the 3D canvas, URL parameters, fragment and the location of a missing page. The title, canonical URL and social preview follow the active page.
- GSAP, ScrollTrigger, Lenis and Three.js retain their existing jobs. The language switch still runs the text effect when motion is enabled.
- Enabled TypeScript import checks for unresolved paths and duplicate references, including aliases. GSAP uses its named export.
- Added stack and bundle checks, Istanbul coverage thresholds and a Worker dry run. `npm run verify:local` follows them with Playwright and axe. See [Main commands](../README.md#main-commands).
- Added an offline D1 export check. Visit tracking follows consent across tabs. The Worker and report group unknown sources under `other`.
- Replaced Motion with the Web Animations API and CSS. Both forms use the Turnstile script directly. Contact feedback uses Sonner and the Worker calls Resend with `fetch`.

## 2026-12-25 (code rules)

- TypeScript checks the site and the Worker with the flags of Astro "strictest". An indexed read can be missing, so the code proves the value or handles it.
- ESLint checks the accessibility of `.astro` files too, not only of `.tsx`.
- The theme is `data-theme` on `html`. It was the class `dark`, the last class of the site.

## 2026-12-25 (release flow)

- A pull request to `main` is the only way to publish. The Mac runs all the tests before a push, and GitHub only publishes and checks the four addresses. See "Release" in the README.
- Added a browser test: errors, sideways scroll, language and theme on the home page and the map.
- The CV text of the chat goes to the file that the Worker reads. After the move to `worker/modules`, the script wrote a file that nothing used.

## 2026-12-25 (Astro)

- Moved the site from Next.js to Astro, with the same page, 3D and motion. The pages are static files now, and a small Worker answers the API. OpenNext and wrangler are gone: the site uses `cf`.
- The code of the home page is 389 KB compressed. It was 475 KB.
- An unknown address now has the title of the 404 page. Before, it had the title and the social picture of the home page.
- The live map also works in local development.

## 2026-12-24 (check of all screens)

- Path: the text starts below the years of the canvas in every window. Before, it touched them on large windows and left the window on low ones.
- Low phones: the islands and the timeline get smaller when the text needs the room.
- A phone on its side has two columns, like a computer, so the text no longer runs over the islands. One project text leaves before the next one comes.
- Text that comes in from a side stays inside the window.
- A detection label that would cover another one stays hidden.

## 2026-12-24 (drones and birds)

- A click on a drone brings an arm with a rifle from below: it shoots, and the drone explodes. A click on a bird brings a hand with seeds: the birds eat from it and fly away. Both pass in front of the text and also work without WebGL.

## 2026-12-24 (package updates)

- Updated all packages for security fixes: Next.js 16.5, React 19.3, three 0.188, the Cloudflare adapter and wrangler. ESLint stays on 9 and TypeScript on 6, because the lint tools of Next.js do not accept the next major versions.
- The TypeScript target is ES2017, because the build refuses ES5.

## 2026-12-23 (explore page)

- Added `/esplora` and `/en/explore`: the archipelago in the block style of the site. The buildings are the Blender models of the earlier 3D game, cut into blocks of 20 cm. The map is 1.5 MB, and the game was 75 MB.
- Split the map builder and the map engine into small modules. The map file is the same, byte for byte. The guard for slow devices is now one module for both pages.
- Redrew the archipelago at 250 x 230 meters with open water between the islands. Added a volcano in the middle, and a different idea for each place. The Blender models are parts of a new layout.
- Made the explore page a game. The map is 480 x 440 meters, with the same size of buildings, bridges and roads, and bridges that never cross. The projects moved to the flying island (cannon), the skills to a land island, and the race island has no bridge (boat, then Tesla).
- Added a preloader with a flight to the pier and a camera that turns all around. Added running, jumping, a touch stick, quick trips, a small map and 50 golden blocks. Added a race with a ghost, a dance game, and shared lists of scores (`/api/scores`, table `scores`).
- Made the race island about three times larger, with a track of 716 meters, hills, arches of rock, tires and a stand. The race has two laps. The map is 624 x 440 meters, and the boat can sail around it.
- Built the bridges again with depth: towers, cables, trestles, arches and rails. Added gates, totems, towers of computers, stalls, sea arches and buoys.

- Gave each island hills, and made the flying island a cone of rock. Below it the sea is a funnel with a whirl that takes boats, and wind comes out of it. Made some islands a little wider, so roads are free. The build now checks this.
- Added collisions with a result: the car explodes and comes back, boats push each other, and the boat lands at the islands with a gangway. Drew and animated the hoverboard again.
- Took the map out of the header. A pull on the lower edge of the home page tears it, and the visitor falls to the map. The way back is the same in reverse. The fall holds the new preloader.
- Added sounds, day and night that go on during the game, rain, storms and volcanic eruptions. Added five missions about the projects, a photo mode, and the other visitors on the map (Durable Object `Crowd`, own Worker entry).
- Checked every size, overlap and way of the map. The walker has real limits: no steep climbs, he slides down slopes and falls over edges. The pier, the gangway, the rails, the parked cars and the loudspeakers have the scale of a person. Trees do not grow into each other, rails stop the walker, boats keep free water, and roads are level.
- Organized the controls of the map again. One bar has five tools, and the nine places are in the open map. The small map is a button. The card of a place opens only when the visitor asks. On a tall phone the texts come from the lower edge. The map fills the window: its header has one way back, and the help has the links of the footer.

## 2026-12-23 (cleanup and quality round)

- Split the stage engine into modules with one job each. Layout and click effects are the same as before.
- Moved the texts to one file per language and the facts to `content/site.ts`. The chat now reads the same texts as the page.
- The server returns error codes, and the page shows them in its language. A message that the email service refuses is no longer shown as sent.
- Removed Tailwind, the unused UI kit, five images and twelve packages.
- Each language has its own root layout. The first language follows the browser and not the country.
- Rebuilt the 404 page on the stage, `/docs/api` in the site style, the social pictures and the icons. Added an error page.
- Replaced the portrait with a newer photo, in the 3D face and in the fallback without WebGL. The face frame is narrower, because the headphones are gone.
- Added a simple 2D version of every drawing for browsers without WebGL (`lib/stage/sketch.ts`, `lib/stage/poses.ts`). Removed the three console errors of that case.
- Drew the eyes of the 3D face by hand, because the sun hides them in the photo, and made the nose lower.
- Added the visit counter of Cloudflare and its technical cookie to the privacy page.
- Added visit statistics with consent: a cookie question in the site style, `/api/visits`, a D1 database and `npm run stats`. Added the pages `/privacy` and `/en/privacy`. See [STATISTICS.md](./STATISTICS.md).
- Added live reduced motion, high contrast, print, no-script reading, font preload, a sharper canvas and cache headers. See [OPTIMIZATION.md](./OPTIMIZATION.md).

## 2026-12-23 (interaction round)

- Replaced experience and education with one timeline. Tracks have their real length, and the page shows everything that runs at the same date.
- Replaced the palms with five machines that match the skill categories. Hover links the list and the canvas both ways.
- Each chapter now answers the pointer and the click in its own way. The header, the footer and controls start no effect.
- A link to a far chapter makes one direct change. A link to a neighbor glides slowly.
- The language change turns the text into code and back. Lines do not move.
- Chapter titles keep their final lines during the animation.
- Rebuilt the relief of the portrait: more depth, shading from the height map, and all blocks on the head.
- Rebuilt the parachute, and crates now stand on letters, buttons or the body.
- Every crate now comes under a parachute of blocks. Before, only one crate in four had one, often above the screen.
- Each broken crate gives a coin. Five coins turn the scene to gold.
- The timeline follows the pointer. A click fixes the date, a second click frees it, and a drag moves it.
- Set the start of the MSc to September 2026.
- Gave Home, About, Ask and Contact four different click effects: turning tiles, a sliced head, a volcano, and a word that falls to the ground.
- The box around a skill now fits the part that comes forward.
- Made Contact shorter by the height of the footer, and put the ground of its fallen word above the footer.
- Revised the texts in both languages: plain Italian instead of mixed terms, clearer skill categories, and Turin in the biography.
- On phones, crates land on the drawings and not on the titles, because the text sheet cut them in half.

## 2026-12-22 (tropical and high-tech trial)

- Gave each shape six colors and a tropical style with technology inside. Added a shore ribbon, floating islands on circuits, one palm for each skill, a planet, and data lights in all of them.
- Rebuilt the portrait with real photo colors and a height map. Before, brightness set the height, so the background stood in front and the nose went in.
- Text and body now change side at each chapter, at each project, and between experience and education. Text arrives from its own side.
- Added a crate that breaks, and detection boxes on the face and the crate.
- Rebuilt the projects chapter. Each project now has its own working world, and the screenshots are gone. The projects come from the CV of 2026-11-03. They cover an AI assistant, computer vision for Aptar, self-hosted infrastructure, recommendations with a neural network, and the university rooms platform. The shop and the WordPress sites are out.
- Removed fixed loops: crates, guests, events and flight paths are random.
- Updated the fallback CV in `public/`. It was the June version.
- Replaced the chat model. Cloudflare had retired Llama 3.1 8B on 2026-05-30, so every question failed. It now uses Gemma 4 26B.
- The chat reads all the knowledge instead of four keyword matches, which missed simple questions. Phone numbers are removed before the text goes to the model.
- Development uses the public Cloudflare test keys, because the real key refuses `localhost`.

## 2026-12-22 (living stage redesign)

- Replaced the particle hero and all separate effects with one persistent WebGL body of blocks. It becomes a ribbon, the portrait, a project frame, five steps, skill towers, a sphere and a localized word.
- Each chapter has its own light and dark colors. A theme or chapter change spreads through the blocks as a wave.
- Added the Auto theme, a pre-paint theme script, and a language switch that keeps the stage running.
- Added variable-width titles, a hover detector, a recommender demo with made-up weights (labeled), and personAI as its own chapter.
- Moved styles of the one-page site to `app/site.css`, without classes or inline styles.
- Removed the old section components, boot screen, custom cursor, grain, marquee and skill sphere, plus their unused strings.
- Added `npm test` for shapes, progress, contrast and theme.
- Added `motion`, Anybody and Instrument Sans.
- Added reactions: click wave, portrait that follows the pointer, project burst and one tower for each skill. Added a sphere that stirs while the chat waits, and a thank-you word after an email.
- Added a full-screen menu below 1120px and the chat to the header links.
- Allowed `127.0.0.1` and `192.168.*.*` in development. Next.js blocked its scripts there and the page stayed static.
- Fixed the first chat question and a fast first email: the anti-bot check ran before its script was ready, so they failed after 30 seconds. Both now share `components/guard.tsx`.
- Lowered the layout shift at load from 0.33 to 0.03 on desktop.

## 2026-06-14 (GSAP motion upgrade)

- Added GSAP 3 (ScrollTrigger + SplitText, both free since 3.13) as the scroll-choreography engine, behind a single entry point `lib/gsap.ts`. Components import `{ gsap, ScrollTrigger, SplitText }` from there, never from `gsap` directly.
- Bridged Lenis to GSAP's ticker and to ScrollTrigger in `components/system/smooth-scroll.tsx` (`gsap.ticker.add`, `lenis.on("scroll", ScrollTrigger.update)`, `lagSmoothing(0)`). One rAF handles all scroll work. Reduced motion still disables it.
- Rebuilt kinetic headings on GSAP SplitText: char-level masked reveal triggered by ScrollTrigger (`once`). The split waits for `document.fonts.ready` and reverts on unmount. Changing the text triggers a remount via `key`. Same public API.
- Added oversized ghost section numerals (`components/section-ghost-number.tsx`), parallax-scrubbed via ScrollTrigger behind sections (`aria-hidden`, `.ghost-num`).
- Added batched entrance reveals (`components/system/reveal-manager.tsx`) via `ScrollTrigger.batch` for any `[data-reveal]` element. The initial hidden state is JS-applied so content stays visible without JS / under reduced motion.
- Made the projects rail cinematic on desktop (≥1024px, fine pointer, no reduced motion). `gsap.matchMedia` pins `#projects` and scrubs the card track horizontally with a progress bar and velocity-linked skew. Touch keeps the momentum drag rail. Card tilt uses `gsap.quickTo`.
- Rebuilt the custom cursor as a two-layer dot + trailing ring via `gsap.quickTo` with contextual `data-cursor` states through document-level event delegation. Magnetic pull now uses `gsap.quickTo` + `elastic.out` snap-back (props simplified to `{children, strength, radius, className}`).
- Migrated decorative scroll work in `intro.tsx` and `experience.tsx` from `lib/scroll-signal` to ScrollTrigger. `lib/scroll-signal.ts` now exists for **functional scroll state only** (`header.tsx`, `scroll-progress.tsx`).
- Hardened the hero canvas: touch tier (7k particles + DPR 1.25 on coarse pointers vs 22k/1.6 on fine). Rendering pauses on `visibilitychange`. A double-rAF guard handles hidden-tab loads.
- **Persistent full-page canvas trialled and reverted.** An earlier step made the particle canvas a fixed site-wide background with per-section scene states. The owner requested a rollback. Now the particle field is **hero-only again** (contained in `#hero-section`). Only the perf fixes above were kept; there is no `components/scene/site-canvas.tsx` and no per-section scene state.
- Security/quality: `app/api/personai/route.ts` no longer echoes internal error text (logs server-side, returns a generic message). `next.config.ts` HSTS gains `includeSubDomains; preload`. `lib/security.ts` trusts loopback origins only in dev or when the request Host is itself loopback (preview). `@types/three` moved to devDependencies.
- Registered `MotionPathPlugin` in `lib/gsap.ts` (free in GSAP 3). Ported branch B's "pulsing dot travels the arc" flourish to GSAP in `components/education.tsx`. A `.radar-traveller` `<circle>` rides `#edu-arc` via `motionPath` (yoyo, `power1.inOut`, ~2.8s). Added a `sine.inOut` scale pulse and a CSS `drop-shadow` glow. The tween is gated by a ScrollTrigger (`onEnter`/`onLeave`/`onEnterBack`/`onLeaveBack` toggle `play`/`pause`) so it never loops off-screen. Under `prefersReducedMotion()` it stays parked at the arc start with no tween. Cleanup kills the trigger + both tweens (StrictMode-safe). No framer-motion.

## 2026-06-01 (production hygiene pass)

- Moved the public Turnstile site key into source so the client widgets no longer depend on a missing build-time env var in production.
- Reset and re-executed the Turnstile widget before each send attempt to keep the token lifecycle fresh on both chat and contact.
- Moved toast notifications to the bottom-center and restyled them to match the app's frosted panel language.
- Disabled Wrangler observability logs/traces/persistence in `wrangler.toml` per the requested production config.
- Reworked the social preview card to use the same light palette, accent, and card language as the site instead of a dark standalone poster style.
- Swapped the hero CTA icons and the contact submit icon to the same bootstrap-style icon family as the theme toggle for visual consistency.
- Refined the skills sphere interaction so it keeps its original idle motion. The sphere can be grabbed with the cursor, and now preserves release inertia without springing back to a rest pose.
- Fixed the skills sphere auto-rotation so it stays at a constant baseline speed instead of accelerating over time.
- Kept the Fibonacci lattice for the skills sphere positions, but shuffled the tag assignment so categories no longer cluster into visible bands.
- Added explicit spacing between CTA text and inline icons so button labels breathe correctly.
- Restored the Italian header menu labels in the `it` dictionary so the nav is localized again on the Italian route.
- Removed the orphan `SubmitBtn` component and localized the Italian menu label for skills to `Competenze`.
- Removed the manual `twitter:image` override so Next can use the generated `twitter-image` route instead of the static portrait.
- Added `security.txt` at both `/.well-known/security.txt` and `/security.txt` with contact, language, canonical, and expiry metadata.
- Replaced the generated `robots.txt` route with a static public file so Content-Signal directives can be declared explicitly for ai-train, search, and ai-input.
- Added homepage Link headers plus a machine-readable `/.well-known/api-catalog`, a human-readable `/docs/api` page, and browser WebMCP tool registration for agent discovery.
- Added baseline HTTP security headers on the main routes: HSTS, nosniff, no framing, strict referrer policy, and a restrictive permissions policy.
- Added a strict-but-compatible CSP, plus same-origin checks and lightweight per-IP throttling for `/api/personai` and the contact form server action.
- Deferred non-critical client layers until idle time: smooth-scroll, custom cursor, WebMCP registration, and toast portal now mount after the first idle slot. The hero chat also mounts lazily behind a skeleton placeholder.
- Added `content-visibility:auto` to below-the-fold sections and the footer so the browser can skip rendering work until those blocks approach the viewport.
- Loosened the CSP only in development with `unsafe-eval` so React Refresh works without weakening production security headers.
- Restored a minimal root layout so `not-found.tsx` has a valid app root and the build can complete cleanly again.
- Aligned the root `body` attributes with the route-group layouts to eliminate the hydration mismatch caused by duplicated layout wrappers.
- Removed the duplicated `<html>/<body>` wrappers from the route-group layouts and mounted the cursor on `not-found` so the 404 stays interactive without breaking hydration.
- Promoted the custom cursor to the root layout so it is truly global instead of being owned by the 404 or a route shell.
- Moved the `/docs/api` surface under a docs shell that reuses the site chrome, so the technical page no longer feels detached from the brand.
- Reworked the docs page cards to use the same rounded-panel language, spacing, and widths as the rest of the design system.
- Rebuilt the docs page as a stacked sequence of site-style sections and cards instead of a separate two-column technical layout. It now reads as part of the same brand system.
- Trimmed the docs content down to the discovery facts only: link headers, catalog paths, WebMCP tool names, and the external capabilities note.
- Added a WebGL capability guard to the hero canvas. Browsers without a usable context skip the Three.js setup cleanly instead of throwing console errors.

## 2026-06-01 (content alignment pass)

- Aligned the public site content with the updated CV and preserved `WordPress Websites` as the last project card in the horizontal rail.
- Updated the SEO keywords and i18n documentation to remove the last legacy "Full-Stack Developer" wording.
- Kept the project rail order stable because it is driven by `t.projects.items` and `projectsData` in the same sequence.
- Switched the CV download endpoint to the repo's `single-column` PDFs. Made the knowledge sync fetch the remote PDF automatically, with a local fallback only if the remote source fails.
- Restored the hero's hover-driven repulsion field for the mouse, including sessions where the formation has already completed.
- Added a GitHub Actions deploy workflow that runs `npm run deploy` on pushes to `main`. Declared the Worker custom domains in `wrangler.toml` so the production origin can move off the old Pages project.
- Added a Cloudflare country-based locale redirect on `/` so Italy lands on `/` and every other country lands on `/en` without client-side guessing.
- Removed the `CONTACT_EMAIL` worker secret by using the public site email directly in the contact action, reducing the runtime secret count further.
- Restored the three-step education section order in the requested visible order: Triennale, Tesi Triennale, Magistrale in corso.
- Reworked the social preview card so the OG/Twitter image matches the site language better and removed the standalone "MD" monogram look.
- Switched the invisible Turnstile flows to wait on the widget response promise instead of a manual timeout path. This should reduce false "security check expired" errors in production.

## 2026-06-01 (SEO + locale route pass)

- Added a real English locale route at `/en` while keeping `/` as Italian.
- Moved locale handling into separate root layouts under route groups so the server emits the correct `<html lang>` on the first response for both locales.
- Added locale metadata with canonical + `hreflang`, plus JSON-LD (`Person`, `WebSite`, `WebPage`) for search/LLM discoverability.
- Reintroduced code-generated OG/Twitter previews with locale-specific `opengraph-image.tsx` and `twitter-image.tsx` files.
- Centralized the shared locale metadata in `lib/seo.ts` so the IT and EN pages only declare their locale-specific entry point.
- Refined the social preview card design to be more editorial and less template-like.
- Slowed the first hero particle formation and delayed the hero content reveal until the explosion completes, to avoid any overlap.
- Slowed the marquee ticker slightly and increased the magnetic pull / settle time on the main CTA and contact submit button.
- Delayed the hero repulsion field until the name formation starts dispersing, so the pixel-built name stays readable during the assembly phase.
- Reduced the hero wordmark size in the particle target canvas so both lines fit comfortably without edge clipping.
- Fixed the hero reveal trigger by listening for the formation-complete event on `window`, matching the canvas emitter.
- Reworked the hero into a single phase timeline (`assemble` → `hold` → `disperse` → `complete`) so the reveal feels less mechanical and the repulsion starts only during dispersion.
- Tightened the hero timing so the wordmark stays up a bit less and the content reveal starts slightly later, inside the dispersion window.
- Smoothed the reveal transition so the hero fades in instead of snapping in behind the wordmark.
- Increased the magnetic follow strength of the hero CTA and contact submit button.
- Upgraded the hero CTA and contact submit button to a radial magnetic field with elastic return, limited to those two buttons.
- Expanded the magnetic field to track the global pointer position. Both CTA buttons start attracting before the cursor actually touches them and settle back smoothly when it leaves the field.
- Stabilized the magnetic CTA behavior by measuring from a fixed wrapper and translating an inner element only. Reduced the hero/contact radii so the field does not bleed into nearby UI.
- Reworked the CTA magnetic force from normalized radial motion to a capped cursor-follow vector. The buttons pull toward the cursor instead of orbiting around it.
- Added an inner lock zone to the two magnetic CTAs so the button center snaps to the cursor once it is close enough. Kept a smaller outer attraction radius.
- Collapsed the footer to a single row by removing the footer tagline copy and keeping only the brand and copyright line.
- Reduced the CTA button footprint and aligned the hero CTA and contact submit button to the same compact size and typography.
- Routed the CV button through a local `/cv/[lang]` download endpoint that fetches the locale-specific PDF from the dedicated curriculum repo.
- Updated the sitemap to expose `/` and `/en` as crawlable URLs instead of fragment links.
- Updated the language toggle to navigate between locale URLs rather than only swapping client state.
- Refactored the shell so both locales share the same content/components without duplicated layout code.

## 2026-06-01 (language sync + fallback cleanup)

- Fixed the document language attribute so `context/language-context.tsx` now mirrors the active locale onto `<html lang="...">` after hydration and on every toggle.
- Removed fallback defaults that were no longer buying safety:
  `components/typed-text.tsx` now requires `roles`.
  `content/site.ts` reads the first `heroFacts` entry directly.
  `components/skills.tsx` reads translated category labels directly.
- Kept fallbacks that still protect SSR, user storage, and external services:
  theme/lang hydration, reduced-motion checks, Cloudflare bindings, Turnstile, and server/API error guards.

## 2026-05-30 (cleanup + optimization pass)

- Removed 19 orphaned modules after removing routes and redesigning the site.
  `components/content/*`, `page-hero(-aside)`, `home-panels`, `personai-chat`,
  `personai-preview`, `project`, `projects`, `section-divider`, `section-heading`,
  `theme-switch`, `system/{action-cluster,ambient,panel}`, `ui/card`. Kept
  `content/site.ts` for `lib/personai`.
- Pruned dead `lib/data.ts` exports (`navLinks`, `heroHighlights`, `homePanels`,
  `aboutPillars`) and dropped the 5 unrendered project image imports + `imageUrl`.
- Removed the unused `stats` i18n block and the dead `.divider-wipe` CSS.
- Deleted the dead `active-section-context` (no consumers) and unwrapped it from layout.
- Consolidated all scroll-linked work onto `lib/scroll-signal` (one rAF-throttled
  listener). `scroll-progress`, `header` (with change-guard), and `experience`
  now subscribe instead of each adding their own `scroll`/`resize` listeners.
- Uninstalled `react-parallax-tilt` (route-only, now unused).
- i18n is the display source of truth for section text; `lib/data` keeps
  tags/icons and feeds the personAI knowledge base.

## 2026-05-30 (WOW polish + cleanup prep)

- Removed the text-scramble ("matrix") effect. It swapped to a mono font mid-animation and snapped on settle. Deleted `scramble-text.tsx` and its CSS; the contact heading now renders plainly. Section titles already use `KineticHeading` (transform-only, no font swap).
- Replaced the incoherent rainbow holographic project-card effect with a subtle on-palette accent sheen that follows the cursor (kept the 3D tilt + accent top-bar).
- Removed the stats strip ("5 years / 20 projects / ...") and deleted `stats-strip.tsx`.
- Fixed `KineticHeading` word spacing (the inter-word space was clipped by the word-mask overflow → "Chisono"); now spaced via margin.

## 2026-05-30 (layout/animation fixes)

- Fixed the cursor **spotlight** appearing as a fixed-width "box": `SpotlightSection`s are now full-bleed with an inner `Container` (max-w-1100). The radial glow spans the whole viewport instead of clipping at the content edge (about/skills/experience/contact).
- Fixed the hero: the absolute scroll hint was overlapping the CTA row. Reduced hero content height (tighter gaps/padding, chat 180→160px) and the scroll hint now only renders on tall viewports (`min-height:940px`) and is `pointer-events-none`.
- Removed the mobile **hamburger** menu (and its CSS); the section nav shows from `md` up.
- Verified: no console errors, no overlap, full-width spotlights, lint + build green.

## 2026-05-30 (i18n completion + single-page consolidation)

- Extended `content/i18n.ts` to cover **all** home content. This includes projects, experience, education cards, and skill-category labels in both languages (tags/icons stay from `lib/data.ts`).
- Made the hero mini-chat **theme-aware** (light + dark palettes via `.chat-*` classes) and the greeting now renders live from i18n.
- `ScrambleText` now shows the live `text` when idle, so language switches update already-revealed titles instantly.
- Consolidated to a **single page**: removed the `/about`, `/projects`, `/experience`, `/contact`, `/personai` routes (kept `/api/personai` for the hero chat).
- Fixed a real hydration mismatch in `context/theme-context.tsx`: `mounted` now starts `false` and reconciles the stored theme post-mount. SSR and first client render agree (was flipping the nav theme icon).
- Verified end-to-end in the browser: IT/EN toggle across every section, light/dark + light chat, scroll-spy nav, sphere/radar/timeline/holographic animations. No console errors appeared.
- Note: components that only served the removed routes (e.g. `projects.tsx`, `project.tsx`, `page-hero*`, `content/*`, `personai-chat.tsx`) are now unused. Left them in place for later cleanup.

## 2026-05-29 (design-fidelity pass)

- Rebuilt `header.tsx` to the design's minimal nav: `MD.` logo, lowercase mono anchor links, scroll-spy active state, `scrolled` blur, mobile hamburger. This replaced the old route-panel header.
- Moved the theme toggle into the nav and removed the floating `ThemeSwitch`.
- Added a working **IT/EN** language system: `content/i18n.ts` dictionary + `context/language-context.tsx` (default Italian, the design's primary language). All home chrome now reads from it.
- Made the hero **theme-aware**: `--hero-bg` token, tokenized hero text colors. `hero-canvas.tsx` now follows light/dark via a class `MutationObserver` (normal blend + dimmed palette in light).
- Rebuilt `about.tsx` to the design's bio + `profile.json` terminal card.
- Rebuilt `contact.tsx` to the design's two-column layout (head + accent em, social rows, form) while keeping the real `sendEmail` action.
- Localized eyebrows/titles/labels across education, skills, projects, experience, stats, footer, and submit button.
- Nav anchors use `/#section` so they work from any route.

## 2026-05-29

- Rebuilt the home route as a single-page, anchor-scrolled experience (`hero → about → education → skills → projects → experience → contact`).
- Added the design's signature interactions as modular client components:
  - `skill-sphere.tsx` - 3D Fibonacci tag sphere (auto-rotate + cursor rotation, category dim/glow), driven by real `skillsData`.
  - `education.tsx` - new radar section with the animated Pescara↔L'Aquila arc and cross-highlighting pins (degree + thesis).
  - `projects-rail.tsx` - horizontal drag-scroll holographic project cards from real `projectsData` (kept separate from the `/projects` route components).
  - `scramble-text.tsx`, `magnetic.tsx`, `system/spotlight-section.tsx` - reusable reveal/pointer effects.
- Upgraded `experience.tsx` to an SVG-draw-on-scroll timeline with animated markers.
- Wired the hero chat (`hero-mini-chat.tsx`) to the real `/api/personai` endpoint.
- Hardened `hero-canvas.tsx` against the StrictMode double-mount WebGL race (cancellation guard) - removed a 250+ warning console flood.
- Fixed the hero clipping under the fixed header (stale negative margin from the old padded layout).
- All new effects live behind design tokens in `app/design-system.css` and respect `prefers-reduced-motion`.

## 2026-04-21

- Continued phase 2 of the design-system migration.
- Refactored `about`, `skills`, `experience`, `contact`, and `personAI` chat toward `components/system/*`.
- Removed legacy global helper usage from active components.
- Simplified `personAI` positioning so it reads as a place to ask questions, not as a technical AI demo.
- Added repo docs for codebase structure, design system, personAI, optimization, and AI workflow.
- Added AI-facing repo files for Codex, Claude, Copilot, Cursor, and generic LLM discovery.
- Rebuilt `projects` around a stable two-column media/content pattern and removed the old offset-heavy layout.
- Simplified `contact` and `personAI` chat so they rely more on existing panel structure and less on bespoke conversation chrome.
- Added a reusable ambient backdrop layer and tightened secondary page heroes so they feel less card-like.
- Tightened home hero and page copy so the site reads more directly and with less filler text.

## 2026-06-03 (performance pass)

- Lazy-loaded the 3D skills sphere when its section approaches the viewport, keeping the same layout but removing the widget from the first interactive bundle.
- Removed `framer-motion` from the about and contact sections, replacing the entry animations with plain layout markup to reduce client-side work.
- Re-ran Lighthouse against a production-served build and confirmed the home performance score now lands at 91/100 on the local production server.
