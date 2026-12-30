# AGENTS.md

Repository instructions for coding agents (Codex, Claude Code, Copilot, Cursor, Windsurf, etc.).

## Read this first

1. [README.md](./README.md) — stack, commands, section map
2. [docs/INDEX.md](./docs/INDEX.md) — full doc index
3. [docs/CODEBASE.md](./docs/CODEBASE.md) — architecture, file map, data flow
4. [docs/DESIGN-SYSTEM.md](./docs/DESIGN-SYSTEM.md) — tokens, primitives, reuse rules
5. [docs/COMPONENTS.md](./docs/COMPONENTS.md) — component catalog
6. [docs/ANIMATION-GUIDE.md](./docs/ANIMATION-GUIDE.md) — motion patterns
7. [docs/WORKLOG.md](./docs/WORKLOG.md) — recent changes

## Architecture summary

- **One-page** single-scroll site. Chapters are stacked in `src/features/home/home.astro`.
- **No multi-page routes** — `/about`, `/projects`, `/experience`, `/contact` do not exist.
- **Worker routes** in `worker/api.ts` include chat, contact, scores, health and visits. Contact uses Cloudflare's `EMAIL` binding. [Visit statistics](./docs/STATISTICS.md) require consent before writing events to D1.
- **i18n**: `src/i18n/` is the source of truth for all visible text (IT + EN).
- **Facts**: `src/site.ts` holds the address, email, links, project tools and skills.

## Important files

| File | Purpose |
|---|---|
| `src/features/home/home.astro` | One-page layout: order of all chapters |
| `src/layouts/document.astro` | Document of every page: fonts, styles and pre-paint theme script |
| `src/styles/site.css` | All styles |
| `src/features/stage/lib/` | Shapes, palettes, shader and engine of the 3D body |
| `src/i18n/` | All UI strings, one file per language |
| `src/site.ts` | Facts without language |
| `src/lib/scroll-signal.ts` | Shared rAF scroll listener — subscribe here, never add own listeners |
| `src/lib/motion.ts` | Reduced motion and pointer checks |
| `src/layouts/site.ts` | Native scene lifecycle, theme and language controls |
| `worker/modules/personai.ts` | Knowledge, prompt and Workers AI call |
| `worker/modules/cv-text.ts` | CV text for personAI, written by a script |
| `worker/modules/personai.ts` | personAI HTTP endpoint |
| `src/features/home/`, `src/features/stage/` | Page sections, canvas and elastic titles |

## Working rules

- A new section is a `section[data-chapter]` with a `data-part="sheet"`. Give it a shape and a palette.
- Use `ElasticTitle` for chapter titles.
- Style with `data-part` selectors in `src/styles/site.css`. No classes and no inline styles .
- Do not add scroll listeners. Use `src/lib/scroll-signal` or ScrollTrigger from `src/lib/gsap`.
- Do not add a second canvas or isolated effects.
- Keep copy literal and concise — no filler text, no AI hype.
- Do not reintroduce: `.surface-card`, `.section-copy`, `.eyebrow`, `ScrambleText`, `react-parallax-tilt`.
- After meaningful changes: update the relevant `docs/` file + add entry to `docs/WORKLOG.md`.

## Checks

```bash
npm run check
```

All must pass before considering work complete.

## Web behavior

Follow the local README section on web behavior and local verification. Preserve project-specific authorization rules, mail delivery guarantees, storage bindings and release targets when changing common primitives. Keep test fixtures local to this checkout.
