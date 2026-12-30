# Codebase

Run the development server and its mailbox with `npm run dev`. The development inbox listens on port 8027. The API catalog exposes a linkset with portfolio discovery metadata. Local development captures contact messages in memory.

## Local checks

Node loads `src/site.ts` through the Astro config before Vite provides
`import.meta.env`. Keep that import usable in plain Node.
The visit client orders requests. Its adapter in `src/lib/visits.ts` fixes the
destination and HTTP method for each operation so the outbound audit can check both.

`scripts/ci/web-checks.mjs` dispatches the local checks. Full runs require
the project floors in `scripts/ci/coverage-policy.json` and 100% statement, branch, function and line coverage for the Worker
and for each of the 38 modules listed in `config/shared-coverage.ts`. The [CV sync](PERSONAI.md#knowledge-sources)
reads the English sources at the revision that published the PDF.

The consent panel and theme storage run in the browser suite. The map preview
uses `src/features/explore/lib/map-chart.ts` to draw palette entries onto a
2D canvas. Transparent cells keep the sea visible.

Vitest runs Node, Worker and Chrome suites separately with `npm run test:node`,
`npm run test:api` and `npm run test:dom`. Playwright also runs the end-to-end
suite against the built site. The API catalog check compares the public routes
with the Worker. Shared UI components must stay independent of page code.
The release scripts validate the production target before deployment.

## Stack

- Astro 7 uses the shared Worker defaults in `config/astro-base.ts`. The portfolio prerenders every page in `astro.config.ts`.
- TypeScript modules and native browser APIs
- Astro selects the initial language in HTML. The browser loads that i18next catalog first and prepares the other one when the user requests it.
- Three.js draws one instanced body of blocks behind the page. `astro.config.ts` splits the Three.js core from the WebGL renderer.
- GSAP 3 with ScrollTrigger (type driven by scroll)
- Web Animations API and CSS transitions for interface changes.
- Lenis runs on the GSAP ticker when reduced motion is off.
- Astro Fonts uses local Anybody and Instrument Sans files with licenses in `src/assets/fonts`.
- Local SVGs derive from Lucide 1.96.0. See the ISC and MIT notices in `public/lucide-LICENSE.txt`.
- Git reads native hooks from `.githooks`. Run `npm run prepare` after installing with scripts disabled. Custom hook paths are preserved.
- Plain CSS, no CSS framework
- Cloudflare Workers (server), D1 (visits and scores), a Durable Object (live map), Workers AI (chat)
- `cf`, with the settings in `cloudflare.config.ts`

## Main folders

```
src/
  pages/             # One file for each address, Italian and English
  layouts/           # document.astro: head, fonts, styles, first theme
    site.ts            # Scene lifetime and browser controls
  features/          # One folder for each topic: interface, and its code in lib/
    home/              # home.astro orders the chapters
    stage/             # The 3D body: canvas, elastic titles, shapes, shader
    explore/           # The map: page, cards and engine
    descent/           # The way between the site and the map
  components/        # Parts that every page uses
    scene.astro        # Active scene and its canvas markup
  i18n/              # it.ts and en.ts: all visible texts
  lib/               # Code without interface, for every topic
  styles/            # reset.css, site.css and interface-motion.css
  site.ts            # Facts: address, email, links, skills
worker/              # The server
  modules/             # One file for each topic: contact, chat, scores, visits, CV, live map
  lib/                 # Code for every topic: checks, cookies, anti-bot
migrations/          # Tables of the database
public/              # Files that are sent as they are
scripts/             # Checks and preview in ci/, D1 reports, CV sync, map builder and release.
tests/               # Vitest for the site and Worker, Playwright in e2e/
```

Pages:

- Astro renders the active scene and keeps inactive content in HTML templates. The 404 document only needs its two translations.
- The site shell in src/layouts/site-shell.astro starts src/layouts/site.ts. A scene change releases the old handlers, swaps the content and binds the new controls. Language changes keep the current engine and form elements.
- `404.astro` is the page that is not there, one for each language.

Local development and tests:

- `scripts/dev.mjs` validates the optional port before running local D1 migrations and starting the Worker. See [Main commands](../README.md#main-commands).
- `config/vitest-base.ts` disables automatic environment file loading and focused tests. `config/playwright-base.ts` configures Chrome and a dedicated loopback preview. `tests/e2e/axe.ts` checks whole pages or selected regions.
- `tests/e2e/browser-fixtures.ts` isolates static HTML in `staticPage` and mocks visit requests on demand with `visitMethods`.
- `scripts/ci/coverage-runner.mjs` reads the Worker and site suites from `scripts/ci/coverage-policy.json`. See [Stack and D1 checks](../README.md#stack-and-d1-checks) for private backup retention.

Server:

- `worker/api.ts` uses `worker/lib/health.ts` and `worker/lib/http-security.ts` for health checks and response headers. Explore requests use `src/lib/http-client.ts` for timeouts.
- `worker/index.ts` is the entry. `worker/api.ts` lists the addresses that the server answers. All other addresses are files.
- `contact.ts` sends through Cloudflare's `EMAIL` binding. `mail-contract.ts` requires a nonblank `messageId` for acceptance. The local inbox returns a simulated receipt.
- `personai.ts` is the chat. `scores.ts` holds the lists of the games. `visits.ts` saves statistics after consent and deletes them, with the HTTP answers of `visit-http.ts`. `cv.ts` gives the CV when GitHub does not. `crowd.ts` is the live connection of the map.
- `worker/api.ts` checks `PUBLIC_RATE_LIMIT` by method, route and client, except for health checks. Contact also checks `CONTACT_RATE_LIMIT`. Exhausted quotas return 429 and binding failures return 503. An unexpected API error returns `500 internal_error`.
- `security.ts` checks origins and counts attempts per isolate. `rate-limit-decision.ts` evaluates each attempt. Both forms use `worker/lib/turnstile.ts`. The request builder in `turnstile-request.ts` blocks redirects. A refused proof returns `403 security`. A provider outage or a missing secret returns `503 service_unavailable`, and a missing or wrong secret is also logged.

Client helpers in `src/lib/`:

- `feedback.ts` pairs each localized message with its severity. `toast-feedback.ts` sends it to `src/components/ui/toast-host.ts`. The native live region announces the message once and keeps the dismiss button separate.
- `gsap.ts`: the only place that imports GSAP. `scroll-signal.ts`: the shared scroll listener. `motion.ts` checks reduced motion. `flip.ts` animates changes in position.
- `theme.ts`: the script that sets the theme before the first paint. `locale.ts`: the choice of the first language.
- `seo.ts`: head, `hreflang` and structured data of each page.
- The browser and Worker share `consent-policy.ts`. `consent-state.ts` watches the choice across tabs. `track.ts` names events and `visit-tracking.ts` batches them. Both sides use `visit-source.ts` and `visit-click.ts` in `worker/modules/` to filter events. See [Visit statistics](./STATISTICS.md).

## Page structure

The Worker handles language selection at `/` before Astro runs. With manual
i18n, `src/middleware.ts` passes the resulting path to Astro without a second redirect.

`/` and `/en` show the same seven chapters: home, about, projects, path (`#experience`, work and studies), skills, ask, contact. `src/features/home/home.astro` sets the order.

## Data flow

The Worker exposes the router through `worker/lib/native-router.ts`. The Fetch adapter in `worker/lib/native-router-adapter.ts` applies site policy and finalizes responses around route selection and dispatch.

- `src/i18n/` contains the site copy and localized descriptions. `dictionary[lang]` keeps the typed shape used by components and visit reports.
- `src/lib/seo.ts` builds the head for Astro and the current page. `src/lib/update-head.ts` updates the title, canonical URL, language links, social tags and structured data after a language change or in-page navigation. The missing page keeps its requested URL.
- **Metadata helper**: `src/lib/seo.ts` centralizes locale metadata, `hreflang`, JSON-LD, and shared SEO constants
- `src/lib/agent-discovery.ts` lists discovery links, the API catalog and WebMCP tools. `src/lib/model-context.ts` manages their registration on the home page.
- **Security hardening**: `worker/lib/security.ts` holds the origin check and the request limit; `public/_headers` holds the security, cache and Link headers
- **personAI** uses the English dictionary, `src/site.ts` and the CV text to answer questions about Marco.
- **Errors**: the server sends an `ErrorCode`, and the page shows `t.errors[code]`. Technical details go only to the server log
- **Locale routing**: `/` is Italian and `/en` is English. The cookie `lang` keeps the choice of the visitor. Without it, `/` sends a browser that does not prefer Italian to `/en`. A crawler sends no language and stays on the page that it asked for
- **Social image**: `public/share-it.jpg` and `public/share-en.jpg`, 1200 x 630. Take a new photo when the home page changes
- **Scroll**: `stage.ts` reads chapter positions through `src/lib/scroll-signal` and writes `stageSignal`; the engine reads it on each frame
- **Agent docs**: `/docs/api` is the service documentation entry point, and `/.well-known/api-catalog` is the machine-readable catalog advertised from the homepage via `Link` headers

## Stage modules (`src/features/stage/lib/`)

`engine.ts` creates the parts, connects them and draws each frame. Each part has one job:

| File                                                  | Job                                                                     |
| ----------------------------------------------------- | ----------------------------------------------------------------------- |
| `config.ts`                                           | Names of the shapes, their tilt and sway, effect times, phone width.    |
| `device.ts`                                           | WebGL 2 check and pixel ratio adjustments for slow devices.             |
| `scenery.ts`                                          | WebGL renderer, light and shadows.                                      |
| `sketch.ts`, `poses.ts`                               | The 2D version without WebGL: the painter, and the place of each block. |
| `space.ts`                                            | Shapes and their places in the window, from the body to the screen.     |
| `body.ts`, `uniforms.ts`, `shader.ts`                 | The mesh, its values, its program.                                      |
| `pictures.ts`                                         | Portrait and words as grids of points.                                  |
| `turns.ts`                                            | Turn of each shape: by itself, to the pointer, by hand.                 |
| `pointer.ts`                                          | Hover, drag and click.                                                  |
| `words.ts`                                            | The word of the last chapter.                                           |
| `moods.ts`                                            | Random events.                                                          |
| `crate.ts`, `carrier.ts`, `ledges.ts`                 | The crate, and what it stands on.                                       |
| `arm.ts`, `props.ts`                                  | The arm that shoots the drone or feeds the birds, and what it holds.    |
| `sightings.ts`                                        | Boxes of what the camera sees.                                          |
| `visitors.ts`, `worlds.ts`, `stack.ts`, `timeline.ts` | Guests, projects, skills, dates.                                        |

## Motion

See [ANIMATION-GUIDE.md](./ANIMATION-GUIDE.md).

## Deployment

- Start the site with `npm run dev`.
- Run `npm run verify:local` for the checks, build and Playwright suite. See [Main commands](../README.md#main-commands).
- Follow the [release procedure](../README.md#release) to publish.

## Explore page (`/esplora`, `/en/explore`)

A map of small blocks where a small Marco walks between nine places. Each place opens a card with the facts of the site. The race island needs the boat, and the flying island needs the cannon.

- `scripts/explore/voxelize.py` opens the Blender models of the archipelago and cuts them into blocks of 20 cm with their own colors. Run `npm run explore:models -- <folder of the archipelago project>`. The large models are not in this repository. Their blocks are in `scripts/explore/models/` (about 1 MB).
- `scripts/explore/build_world.py` runs all steps. Run `npm run explore:build`. The result is `public/explore/world.bin`, compressed with gzip. The same code always gives the same file.
  - `plan.py`: the layout. Islands, colors of the land, roads, places and floors. It is the only file with positions: `for_page` writes the ones that the page needs into the map file. The map is 624 x 440 meters.
  - `blocks.py`: the grid, the colors, and the tools that place blocks. `models.py`: the Blender models and their new colors.
  - `terrain.py` also makes the hills and the flying island (a cone of rock). `check_roads()` in `build_world.py` stops the build when something stands on a road.
  - `terrain.py`, `buildings.py`, `bridges.py`, `landmarks.py`, `plants.py`: what stands on the map, in this order. A block that is there already stays.
  - `parts.py`: the things that move.
  - `light.py`, `rows.py`, `world_file.py`: the faces that a visitor can see, the baked sun, shade and lamp light, and the file.
- `src/features/explore/lib/world.ts` reads the faces, the plan and the small map. It also reads walking and sailing areas and heights for the camera. It also finds the way for the walker. It has no Three.js, so the tests can use it.
  - The walker climbs two blocks (40 cm) and slopes up to about 37 degrees. On steeper ground he slides down, and over an edge he falls (`canStep`, `slopeAt`, `fallFrom`). `UP`, `DOWN` and `STEEP` are also in `build_world.py`: change both.
  - The build stops when a road is too steep, too narrow or not free. A test looks for places without a way back.
  - Sizes: the walker is 2.3 m tall and 1.4 m wide. A rail is about 1 m high, and leaves start above his head. The small gangway uses his blocks of 10 cm.
- `src/features/explore/lib/engine.ts` connects the parts and draws each frame:
  - `scene.ts`: the renderer, the map, the sea, and the copies of things that move. `shader.ts`: one square for each visible face, and the sea as one flat square.
  - `walker.ts`: the small Marco: walk, run, jump and board. `view.ts`: the camera and the signs. `input.ts`: tap, drag, pinch, wheel, keys and the stick.
  - `vehicle.ts`: the boat that becomes a Tesla on the beach of the race island, with its collisions. `crash.ts`: the explosion of the car. `dock.ts`: the place beside the land where the boat lies. `flight.ts`: the cannons.
  - `race.ts` and `track.ts`: laps, clock and the ghost of the best race. `dance.ts`: the game of the dance floor. `coins.ts`: the golden blocks.
  - `puffs.ts`: smoke, foam and confetti. `life.ts`: boats, cars, drones and the others. `whirl.ts`: the funnel in the sea below the flying island, its current, and the way of a boat that falls in. `funnel.ts` draws it, and `updraft.ts` is the wind that comes out of it.
  - `store.ts`: what the browser remembers: golden blocks, best race and the three letters.
  - `atmosphere.ts` moves the sky with the clocks of `sky.ts`: day, evening, night, rain and the volcano. `weather.ts` draws the rain and the lightning, `eruption.ts` the fire and the stones.
  - `sound.ts` makes every sound with Web Audio, without files. `quest.ts` shows the light of the mission that runs, and `missions.ts` holds its places. `photo.ts` makes the picture with the line of the name.
  - `figure.ts` is the body of a small person, for the walker and for the other visitors. `crowd.ts` draws the others and talks to the server with the messages of `steps.ts`.
- `worker/index.ts` is the entry of the Worker. It also answers `/api/crowd`, the live connection of the map. `worker/modules/crowd.ts` is the Durable Object behind it: it passes the place of each visitor to the others and saves nothing. One map shows 16 visitors. To see two visitors, open the map in two windows.
- `src/features/explore/lib/scores.ts` has the rules of the shared lists, for the page and for `worker/modules/scores.ts`. The table is in `migrations/0002_scores.sql`, in the database of the visits. The server refuses impossible results, but a skilled visitor can still send a false one.
- `src/features/descent/lib/` is the way between the site and the map. `pull.ts` feels the pull on the lower edge of the page. `director.ts` holds the acts and their times. `painter.ts` draws them on a 2D canvas, so they run while the 3D of the next page loads. `src/features/descent/descent.ts` is in the shell, above both pages, and it changes the route behind the paint.
- `src/features/stage/lib/device.ts` is shared with the home page: the check for 3D, and fewer pixels on slow devices.
- `src/features/explore/` holds the page and its cards. The texts are in `src/i18n/`.
- `public/explore/map.webp` is the picture for browsers without WebGL.
