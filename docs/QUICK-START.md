# Quick Start: Vibe-Coding Guide

New to this portfolio? Start here to understand the DNA and add a feature without breaking the vibe.

## The Vibe

- **One-page, smooth, cinematic** — single scroll descent with linked animations
- **Dark-first, recruiter-friendly** — clear hierarchy, no gimmicks blocking reading
- **Modular, optimal** — reuse components + patterns, one shared scroll listener
- **Bilingual i18n** — all text in one place, toggleable language

## The Stack

- **Next.js 16** (pages + API routes)
- **React 19** (use client for interactivity)
- **Plain CSS** in `app/site.css`, with color tokens for each chapter
- **Lenis** (smooth scroll, one rAF)
- **Three.js** (the 3D body behind the page)
- **GSAP** and **Motion** (type and interface motion)

## File Structure at a Glance

```
app/
  (it)/ (en)/ (docs)/ # Pages, one root layout each
  site.css           # All styles
  api/personai/      # Backend: AI chat endpoint

components/
  site-content.tsx   # Order of the chapters
  chapters/          # One file for each chapter
  stage/             # Canvas, elastic titles, hover detector

content/
  i18n/              # it.ts and en.ts: all UI strings
  site.ts            # Facts: address, email, links, skills

lib/
  motion.ts          # Motion helpers (prefersReducedMotion(), useMotionSetting())
  gsap.ts            # Single GSAP entry point (registers ScrollTrigger + SplitText)
  scroll-signal.ts   # Shared scroll listener
  stage/             # Shapes, palettes, shader, engine
  personai.ts        # Knowledge, prompt and model call

context/
  theme-context.tsx    # Auto/light/dark + localStorage
  language-context.tsx # IT/EN + cookie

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

### 1. Add Copy to content/i18n/

```ts
// In content/i18n/index.ts, add to Copy type:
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
// components/chapters/my-section.tsx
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

Put it in `components/site-content.tsx`. Then give it a shape and two palettes, as [ANIMATION-GUIDE.md](./ANIMATION-GUIDE.md) explains.

### 4. Update navigation

Add the ID to `SECTIONS` in `components/header.tsx`.

**Done!** The section now:
- Appears in the one-page scroll
- Has an anchor link (#mysection) in the nav
- Highlights active section as you scroll
- Uses the theme tokens + motion rules automatically

## Before You Finish

```bash
npm test
npm run lint
npm run build
```

Then check in the browser:

1. Auto, light and dark theme
2. Italian and English
3. Phone width and desktop width
4. Reduced motion
5. Keyboard focus and header links

See [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) for style rules and [ANIMATION-GUIDE.md](./ANIMATION-GUIDE.md) for motion rules.
