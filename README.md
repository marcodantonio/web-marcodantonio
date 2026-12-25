# web-portfolio

One-page portfolio of Marco D'Antonio. One 3D body of blocks changes shape and color through the page. Built with Astro, React, Three.js, GSAP, Motion, Lenis and Cloudflare Workers AI.

## What is in this repo

- Marco D'Antonio's portfolio: full-stack developer & AI engineer
- **One-page** single-scroll experience with anchor-based navigation
- Locale principale in italiano su `/`, con versione inglese su `/en`
- One persistent WebGL stage: shore ribbon, portrait, one world for each project, timeline, tech machines, planet, word
- Auto, light and dark theme, with colors for each chapter
- Reduced-motion and no-WebGL versions
- `/api/personai` backend for live AI chat answering questions about Marco's background
- Deployment on Cloudflare Workers with the `cf` CLI
- Full i18n: IT (default) + EN

## Folders

All web projects use the same layout, one folder for each topic:

- `src/pages/`: one file for each address. `src/layouts/`: the frame of a page.
- `src/features/<topic>/`: all the interface of a topic.
- `src/components/`: only parts that every topic uses. `src/islands/`: the React entry of each page.
- `src/i18n/`: texts. `src/lib/`: code without interface. `src/styles/`: global CSS.
- `worker/modules/<topic>`: all the server code of a topic. One file while it is small, a folder when it grows.
- `worker/lib/`: server code that every topic uses.
- File names are lowercase with hyphens.

## Main commands

```bash
npm run dev       # Local development (port 3000)
npm run dev:chat  # The same with the online model of the chat. It needs a Cloudflare login
npm run check     # Code rules, types, build and tests
npm run format    # Writes the code in the common style
npm test          # Only the tests
npm run build     # Production build
npm run database  # Creates the tables of the local database
npm run deploy    # Publishes on Cloudflare
npm run stats     # Report of the visits
```

## Deploy

- GitHub Actions deploys on every push to `main` using `.github/workflows/deploy.yml`.
- Set these GitHub repository secrets:
  - `CLOUDFLARE_API_TOKEN`
  - `CLOUDFLARE_ACCOUNT_ID`
- Cloudflare custom domains for the Worker are listed in `worker/lib/hosts.ts`:
  - `marcodantonio.it` (main address for search engines) and `www.marcodantonio.it`
  - `marcodantonio.com` and `www.marcodantonio.com`
- The Turnstile widget on Cloudflare must list both domains, or the chat and the contact form fail there.
- The server chooses the language only on `/`: first the cookie `lang`, then the language of the browser. A browser that does not prefer Italian goes to `/en`.
- Worker runtime secrets now only need the email and Turnstile keys:
  - `RESEND_API_KEY`
  - `TURNSTILE_SECRET_KEY`
- `workers.dev` and Preview URLs are disabled for this Worker in `cloudflare.config.ts`.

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
