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
| `sightings.ts` | Boxes of what the camera sees |
| `visitors.ts`, `worlds.ts`, `stack.ts`, `timeline.ts` | Guests, projects, skills, dates |

## Motion

See [ANIMATION-GUIDE.md](./ANIMATION-GUIDE.md).

## Deployment

- Local dev: `npm run dev` (Lenis + hot reload works)
- Build: `npm run build` (Next.js static + SSR)
- Test: `npm test`, `npm run lint`, then a visual browser check
- Cloudflare Workers: `npm run deploy` (uses OpenNext + env bindings)
