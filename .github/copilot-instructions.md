# GitHub Copilot Instructions

## Read first

- [README.md](../README.md)
- [AGENTS.md](../AGENTS.md)
- [docs/CODEBASE.md](../docs/CODEBASE.md)
- [docs/DESIGN-SYSTEM.md](../docs/DESIGN-SYSTEM.md)
- [docs/COMPONENTS.md](../docs/COMPONENTS.md)
- [docs/ANIMATION-GUIDE.md](../docs/ANIMATION-GUIDE.md)

## Architecture

One-page portfolio (`components/site-content.tsx`). No multi-page routes. Sections: about, education, skills, projects, experience, contact. One dynamic route: `/api/personai`.

## Rules

- Sections are `components/chapters/*`, ordered in `components/site-content.tsx`
- Section titles use `ElasticTitle`
- Styles go in `app/site.css` with `data-part` selectors: no classes, no inline styles
- All UI strings go in `content/i18n/` (IT + EN), accessed via `const { t } = useLanguage()`
- Scroll-linked animation: subscribe to `lib/scroll-signal`, never `addEventListener('scroll')`
- Do not reintroduce: `.surface-card`, `.section-copy`, `.eyebrow`, `ScrambleText`

## Checks

```bash
npm test
npm run lint
npm run build
```
