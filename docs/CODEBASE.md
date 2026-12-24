# Codebase

## Stack

- Next.js 16 (SSR-ready, edge-deployed)
- React 19 (client components for interactivity)
- Three.js (one instanced body of blocks behind the page)
- GSAP 3 with ScrollTrigger (type driven by scroll)
- Motion (state changes in the interface)
- Lenis (smooth scroll on the GSAP ticker)
- Anybody and Instrument Sans variable fonts from Fontsource
- Plain CSS, no CSS framework
- Cloudflare Workers AI (personAI backend)
- OpenNext (Workers deployment)

## Main folders

- `app/` — Next.js routes & layout
  - `(it)/layout.tsx` + `(it)/page.tsx` + locale special files — Italian home route (`/`)
  - `(en)/layout.tsx` + `(en)/en/page.tsx` + locale special files — English home route (`/en`)
  - `(docs)/docs/api` — page for AI agents, English only
  - Each group has its own root layout, so the HTML declares the right language. All use `components/site-document.tsx`
  - `[...missing]`, `not-found.tsx`, `error.tsx` — 404 and error page of each language
  - `reset.css` and `site.css` — all styles
  - `opengraph-image.jpg` — social picture of each language, a photo of the home page at 1200 x 630
  - `api/personai` — AI endpoint (POST handler)
  - `api/visits` — saves statistics after consent (POST), deletes them (DELETE)
  - `(it)/privacy`, `(en)/en/privacy` — privacy page
- `components/` — see [COMPONENTS.md](./COMPONENTS.md)
  - `chapters/` — the page sections
  - `stage/` — canvas, elastic titles, hover detector
- `content/` — texts and facts
  - `i18n/it.ts`, `i18n/en.ts` — all visible texts, one file per language. `i18n/index.ts` holds the type
  - `site.ts` — facts without language: address, email, links, project tools, skills
  - `generated-cv.ts` — CV text, written by `scripts/sync-personai-knowledge.mjs`
- `lib/` — utilities & data
  - `locale.ts` — choice of the first language, and the home address of each language
  - `motion.ts` — `prefersReducedMotion()`, and `useMotionSetting()` for effects that must restart when the setting changes
  - `gsap.ts` — single GSAP entry point; registers ScrollTrigger + SplitText. All components import `{ gsap, ScrollTrigger, SplitText }` from here, never from `gsap` directly
  - `scroll-signal.ts` — shared scroll listener, used by the stage
  - `stage/` — shapes, palettes, shader and engine of the 3D body
  - `theme.ts` — theme resolver and pre-paint script
  - `personai.ts` — prompt with all the knowledge, and the model call
  - `cloudflare.ts` — Cloudflare binding helpers
  - `track.ts` — reads views and clicks in the browser. `visits.ts` — checks of a batch, shared with the server
- `context/` — React context providers
  - `theme-context.tsx` — auto, light or dark, saved in localStorage
  - `language-context.tsx` — IT/EN; changes the URL without a page load, so the stage continues
- `actions/` — Next.js server actions
  - `sendEmail.ts` — email form submission via Resend
- `db/` — table and report of the visit statistics
- `public/` — static assets (CV, images)
- `tests/` — Node tests for shapes, progress, contrast and theme

## Page structure

`/` and `/en` show the same seven chapters: home, about, projects, path (`#experience`, work and studies), skills, ask, contact. `components/site-content.tsx` sets the order.

## Data flow

- **Content source**: `content/i18n/` holds all visible text
- **Metadata helper**: `lib/seo.ts` centralizes locale metadata, `hreflang`, JSON-LD, and shared SEO constants
- **Agent discovery**: `lib/agent-discovery.ts` centralizes Link header targets, the JSON api-catalog payload, and WebMCP tool metadata
- **Security hardening**: `lib/security.ts` centralizes origin checks and lightweight rate limiting for the AI/chat and contact surfaces; `next.config.ts` attaches baseline security headers and discovery Link headers
- **personAI**: the chat reads the English dictionary, `content/site.ts` and the CV text, so it never disagrees with the page
- **Errors**: the server sends an `ErrorCode`, and the page shows `t.errors[code]`. Technical details go only to the server log
- **Locale routing**: `/` is Italian and `/en` is English. The cookie `lang` keeps the choice of the visitor. Without it, `/` sends a browser that does not prefer Italian to `/en`. A crawler sends no language and stays on the page that it asked for
- **Social image**: `opengraph-image.jpg` in each language folder. Take a new photo when the home page changes
- **Scroll**: `stage.tsx` reads chapter positions through `lib/scroll-signal` and writes `stageSignal`; the engine reads it on each frame
- **Agent docs**: `/docs/api` is the service documentation entry point, and `/.well-known/api-catalog` is the machine-readable catalog advertised from the homepage via `Link` headers

## Stage modules (`lib/stage/`)

`engine.ts` creates the parts, connects them and draws each frame. Each part has one job:

| File | Job |
|---|---|
| `config.ts` | Names of the shapes, their tilt and sway, effect times, phone width |
| `scenery.ts` | WebGL check, renderer, light, pixel ratio, protection of slow devices |
| `sketch.ts`, `poses.ts` | The 2D version without WebGL: the painter, and the place of each block |
| `space.ts` | Shapes and their places in the window, from the body to the screen |
| `body.ts`, `uniforms.ts`, `shader.ts` | The mesh, its values, its program |
| `pictures.ts` | Portrait and words as grids of points |
| `turns.ts` | Turn of each shape: by itself, to the pointer, by hand |
| `pointer.ts` | Hover, drag and click |
| `words.ts` | The word of the last chapter |
| `moods.ts` | Random events |
| `crate.ts`, `carrier.ts`, `ledges.ts` | The crate, and what it stands on |
| `arm.ts`, `props.ts` | The arm that shoots the drone or feeds the birds, and what it holds |
| `sightings.ts` | Boxes of what the camera sees |
| `visitors.ts`, `worlds.ts`, `stack.ts`, `timeline.ts` | Guests, projects, skills, dates |

## Motion

See [ANIMATION-GUIDE.md](./ANIMATION-GUIDE.md).

## Deployment

- Local dev: `npm run dev` (Lenis + hot reload works)
- Build: `npm run build` (Next.js static + SSR)
- Test: `npm test`, `npm run lint`, then a visual browser check
- Cloudflare Workers: `npm run deploy` (uses OpenNext + env bindings)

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
- `lib/explore/world.ts` reads the file: the faces, the plan, where to walk, where to sail, the tops for the camera, and the small map. It also finds the way for the walker. It has no Three.js, so the tests can use it.
  - The walker climbs two blocks (40 cm) and slopes up to about 37 degrees. On steeper ground he slides down, and over an edge he falls (`canStep`, `slopeAt`, `fallFrom`). `UP`, `DOWN` and `STEEP` are also in `build_world.py`: change both.
  - The build stops when a road is too steep, too narrow or not free. A test looks for places without a way back.
  - Sizes: the walker is 2.3 m tall and 1.4 m wide. A rail is about 1 m high, and leaves start above his head. The small gangway uses his blocks of 10 cm.
- `lib/explore/engine.ts` connects the parts and draws each frame:
  - `scene.ts`: the renderer, the map, the sea, and the copies of things that move. `shader.ts`: one square for each visible face, and the sea as one flat square.
  - `walker.ts`: the small Marco: walk, run, jump and board. `view.ts`: the camera and the signs. `input.ts`: tap, drag, pinch, wheel, keys and the stick.
  - `vehicle.ts`: the boat that becomes a Tesla on the beach of the race island, with its collisions. `crash.ts`: the explosion of the car. `dock.ts`: the place beside the land where the boat lies. `flight.ts`: the cannons.
  - `race.ts` and `track.ts`: laps, clock and the ghost of the best race. `dance.ts`: the game of the dance floor. `coins.ts`: the golden blocks.
  - `puffs.ts`: smoke, foam and confetti. `life.ts`: boats, cars, drones and the others. `whirl.ts`: the funnel in the sea below the flying island, its current, and the way of a boat that falls in. `funnel.ts` draws it, and `updraft.ts` is the wind that comes out of it.
  - `store.ts`: what the browser remembers: golden blocks, best race and the three letters.
  - `atmosphere.ts` moves the sky with the clocks of `sky.ts`: day, evening, night, rain and the volcano. `weather.ts` draws the rain and the lightning, `eruption.ts` the fire and the stones.
  - `sound.ts` makes every sound with Web Audio, without files. `quest.ts` shows the light of the mission that runs, and `missions.ts` holds its places. `photo.ts` makes the picture with the line of the name.
  - `figure.ts` is the body of a small person, for the walker and for the other visitors. `crowd.ts` draws the others and talks to the server with the messages of `steps.ts`.
- `worker/index.ts` is the entry of the Worker. It serves the site of OpenNext, and `/api/crowd`, the live connection of the map. `worker/crowd.ts` is the Durable Object behind it: it passes the place of each visitor to the others and saves nothing. One map shows 16 visitors. The development server has no live connection, so use a deployed preview to see two visitors.
- `lib/explore/scores.ts` has the rules of the shared lists, for the page and for `app/api/scores/route.ts`. The table is in `db/migrations/0002_scores.sql`, in the database of the visits. The server refuses impossible results, but a skilled visitor can still send a false one.
- `lib/descent/` is the way between the site and the map. `pull.ts` feels the pull on the lower edge of the page. `director.ts` holds the acts and their times. `painter.ts` draws them on a 2D canvas, so they run while the 3D of the next page loads. `components/descent.tsx` is in the shell, above both pages, and it changes the route behind the paint.
- `lib/stage/device.ts` is shared with the home page: the check for 3D, and fewer pixels on slow devices.
- `components/explore/` holds the page and its cards. The texts are in `content/i18n/`.
- `public/explore/map.webp` is the picture for browsers without WebGL.
