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

- **One-page** single-scroll site. Chapters are stacked in `components/site-content.tsx`.
- **No multi-page routes** — `/about`, `/projects`, `/experience`, `/contact` do not exist.
- **Only dynamic route**: `/api/personai` (Cloudflare Workers AI, chat endpoint).
- **i18n**: `content/i18n/` is the source of truth for all visible text (IT + EN).
- **Facts**: `content/site.ts` holds the address, email, links, project tools and skills.

## Important files

| File | Purpose |
|---|---|
| `components/site-content.tsx` | One-page layout: order of all chapters |
| `components/site-document.tsx` | Document of every page: fonts, styles and pre-paint theme script |
| `app/site.css` | All styles |
| `lib/stage/` | Shapes, palettes, shader and engine of the 3D body |
| `content/i18n/` | All UI strings, one file per language |
| `content/site.ts` | Facts without language |
| `lib/scroll-signal.ts` | Shared rAF scroll listener — subscribe here, never add own listeners |
| `lib/motion.ts` | Reduced motion and pointer checks |
| `lib/personai.ts` | Knowledge, prompt and Workers AI call |
| `content/generated-cv.ts` | CV text for personAI, written by a script |
| `app/api/personai/route.ts` | personAI HTTP endpoint |
| `components/chapters/`, `components/stage/` | Page sections, canvas and elastic titles |

## Working rules

- A new section is a `section[data-chapter]` with a `data-part="sheet"`. Give it a shape and a palette.
- Use `ElasticTitle` for chapter titles.
- Style with `data-part` selectors in `app/site.css`. No classes and no inline styles .
- Do not add scroll listeners. Use `lib/scroll-signal` or ScrollTrigger from `lib/gsap`.
- Do not add a second canvas or isolated effects.
- Keep copy literal and concise — no filler text, no AI hype.
- Do not reintroduce: `.surface-card`, `.section-copy`, `.eyebrow`, `ScrambleText`, `react-parallax-tilt`.
- After meaningful changes: update the relevant `docs/` file + add entry to `docs/WORKLOG.md`.

## Checks

```bash
npm test
npm run lint
npm run build
```

All must pass before considering work complete.
