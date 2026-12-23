# web-portfolio

One-page portfolio of Marco D'Antonio. One 3D body of blocks changes shape and color through the page. Built with Next.js, Three.js, GSAP, Motion, Lenis and Cloudflare Workers AI.

## What is in this repo

- Marco D'Antonio's portfolio: full-stack developer & AI engineer
- **One-page** single-scroll experience with anchor-based navigation
- Locale principale in italiano su `/`, con versione inglese su `/en`
- One persistent WebGL stage: shore ribbon, portrait, one world for each project, timeline, tech machines, planet, word
- Auto, light and dark theme, with colors for each chapter
- Reduced-motion and no-WebGL versions
- `/api/personai` backend for live AI chat answering questions about Marco's background
- Cloudflare Workers / OpenNext deployment setup
- Full i18n: IT (default) + EN

## Main commands

```bash
npm run dev       # Local dev (port 3000)
npm test          # Stage, contrast and theme tests
npm run lint      # ESLint check
npm run build     # Production build
npm run preview   # Cloudflare OpenNext preview
npm run deploy    # Deploy to Cloudflare Workers
npm run knowledge:sync  # Sync personAI knowledge base from content
```

## Deploy

- GitHub Actions deploys on every push to `main` using `.github/workflows/deploy.yml`.
- Set these GitHub repository secrets:
  - `CLOUDFLARE_API_TOKEN`
  - `CLOUDFLARE_ACCOUNT_ID`
- Cloudflare custom domains for the Worker are declared in `wrangler.toml`:
  - `marcodantonio.it`
  - `www.marcodantonio.it`
- One-time migration step: remove the old Pages binding for the domain in Cloudflare so the Worker becomes the active origin.
- If deploy fails on `www.marcodantonio.it`, delete the old Pages custom domain or DNS record for `www` in Cloudflare first, then redeploy so Workers can claim it.
- Locale auto-selection is server-side on the root route: Cloudflare country `IT` stays on `/`, everything else redirects to `/en`.
- Worker runtime secrets now only need the email and Turnstile keys:
  - `RESEND_API_KEY`
  - `TURNSTILE_SECRET_KEY`
- `workers.dev` and Preview URLs are disabled for this Worker in `wrangler.toml`.

## Core sections (anchor nav)

- `#about` — bio with the portrait in blocks
- `#projects` — five projects, one small world for each
- `#experience` — work and studies on one timeline
- `#skills` — one machine for each category, one part for each skill
- `#ask` — personAI chat
- `#contact` — email form and social links
- `/en` — English version of the full page
- `/api/personai` — backend for the live chat

## Docs

- [AGENTS.md](./AGENTS.md) — Agent setup & environment
- [CLAUDE.md](./CLAUDE.md) — Claude Code instructions
- [docs/INDEX.md](./docs/INDEX.md) — Full doc index
- [docs/CODEBASE.md](./docs/CODEBASE.md) — Architecture & file map
- [docs/DESIGN-SYSTEM.md](./docs/DESIGN-SYSTEM.md) — Design tokens & reusable patterns
- [docs/COMPONENTS.md](./docs/COMPONENTS.md) — Component catalog & usage
- [docs/ANIMATION-GUIDE.md](./docs/ANIMATION-GUIDE.md) — Motion patterns, GSAP/ScrollTrigger, Lenis
- [docs/I18N-GUIDE.md](./docs/I18N-GUIDE.md) — Internationalization setup
- [docs/PERSONAI.md](./docs/PERSONAI.md) — personAI backend & knowledge base
- [docs/OPTIMIZATION.md](./docs/OPTIMIZATION.md) — Performance & bundle tips
- [docs/WORKLOG.md](./docs/WORKLOG.md) — Recent work & changes
