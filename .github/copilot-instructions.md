# GitHub Copilot Instructions

## Read first

- [README.md](../README.md)
- [AGENTS.md](../AGENTS.md)
- [docs/CODEBASE.md](../docs/CODEBASE.md)
- [docs/DESIGN-SYSTEM.md](../docs/DESIGN-SYSTEM.md)
- [docs/COMPONENTS.md](../docs/COMPONENTS.md)
- [docs/ANIMATION-GUIDE.md](../docs/ANIMATION-GUIDE.md)

## Architecture

One-page portfolio (`src/components/site-content.tsx`). No multi-page routes. Sections: about, education, skills, projects, experience, contact. One dynamic route: `/api/personai`.

## Rules

- Sections are `src/components/chapters/*`, ordered in `src/components/site-content.tsx`
- Section titles use `ElasticTitle`
- Styles go in `src/styles/site.css` with `data-part` selectors: no classes, no inline styles
- All UI strings go in `src/i18n/` (IT + EN), accessed via `const { t } = useLanguage()`
- Scroll-linked animation: subscribe to `src/lib/scroll-signal`, never `addEventListener('scroll')`
- Do not reintroduce: `.surface-card`, `.section-copy`, `.eyebrow`, `ScrambleText`

## Checks

```bash
npm test
npm run check
```
