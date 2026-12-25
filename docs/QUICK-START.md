# Quick Start: Vibe-Coding Guide

New to this portfolio? Start here to understand the DNA and add a feature without breaking the vibe.

## The Vibe

- **One-page, smooth, cinematic** — single scroll descent with linked animations
- **Dark-first, recruiter-friendly** — clear hierarchy, no gimmicks blocking reading
- **Modular, optimal** — reuse components + patterns, one shared scroll listener
- **Bilingual i18n** — all text in one place, toggleable language

## The Stack

- **Astro 7** (static pages) and **Cloudflare Workers** (server)
- **React 19** (one island for each page)
- **Plain CSS** in `src/styles/site.css`, with color tokens for each chapter
- **Lenis** (smooth scroll, one rAF)
- **Three.js** (the 3D body behind the page)
- **GSAP** and **Motion** (type and interface motion)

## File Structure at a Glance

```
src/
  pages/             # One file for each address, Italian and English
  layouts/           # Document.astro: head, fonts, styles, first theme
  islands/           # The React entry of each page
  components/        # The parts of the page
    site-content.tsx   # Order of the chapters
    chapters/          # One file for each chapter
    stage/             # Canvas, elastic titles, hover detector
    explore/           # Page and cards of the map
  context/           # Theme, language and change of page
  i18n/              # it.ts and en.ts: all visible texts
  lib/               # Code without interface
    stage/             # Shapes, palettes, shader and engine of the 3D body
    explore/           # Engine of the map
    descent/           # The way between the site and the map
  styles/            # reset.css and site.css
  site.ts            # Facts: address, email, links, skills
worker/              # The server: contact, chat, scores, visits, CV, live map
migrations/          # Tables of the database
public/              # Files that are sent as they are
scripts/             # Tools: visit report, CV text, builder of the map
tests/               # Tests of the server and of the shapes, texts and map
docs/
  INDEX.md           # Doc index
  CODEBASE.md        # Architecture (this file)
  DESIGN-SYSTEM.md   # Tokens + primitives
  COMPONENTS.md      # Component catalog
  ANIMATION-GUIDE.md # Motion patterns
  I18N-GUIDE.md      # Translations
  WORKLOG.md         # Recent work
```

## Adding a Section (The Most Common Task)

### 1. Add Copy to src/i18n/

```ts
// In src/i18n/index.ts, add to Copy type:
mysection: {
  label: string;      // Eyebrow
  title: string;      // ElasticTitle
  description: string;
}

// In dictionary.it:
mysection: {
  label: "// 07 — my section",
  title: "My Section",
  description: "Some text here."
}

// In dictionary.en:
mysection: {
  label: "// 07 — my section",
  title: "My Section",
  description: "Some text here."
}
```

### 2. Create the chapter

```tsx
// src/components/chapters/my-section.tsx
"use client";

import ElasticTitle from "@/components/stage/elastic-title";
import { useLanguage } from "@/context/language-context";

export default function MySection() {
  const { t } = useLanguage();
  return (
    <section data-chapter="mysection" id="mysection" aria-labelledby="mysection-title">
      <div data-part="sheet">
        <ElasticTitle id="mysection-title" text={t.mysection.title} />
        <p data-part="copy">{t.mysection.description}</p>
      </div>
    </section>
  );
}
```

### 3. Add it to the page

Put it in `src/components/site-content.tsx`. Then give it a shape and two palettes, as [ANIMATION-GUIDE.md](./ANIMATION-GUIDE.md) explains.

### 4. Update navigation

Add the ID to `SECTIONS` in `src/components/header.tsx`.

**Done!** The section now:
- Appears in the one-page scroll
- Has an anchor link (#mysection) in the nav
- Highlights active section as you scroll
- Uses the theme tokens + motion rules automatically

## Before You Finish

```bash
npm run check
```

Then check in the browser:

1. Auto, light and dark theme
2. Italian and English
3. Phone width and desktop width
4. Reduced motion
5. Keyboard focus and header links

See [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) for style rules and [ANIMATION-GUIDE.md](./ANIMATION-GUIDE.md) for motion rules.
