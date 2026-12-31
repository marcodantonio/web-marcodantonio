# Design System

## Idea

One body of blocks takes a new shape for each chapter, and the whole page takes a new color with it. Text stays plain and still enough to read.

## Files

- `src/styles/reset.css`: browser defaults that the site does not want.
- `src/styles/site.css` sets the layout and component styles. `data-part="page"` is a page of text without the stage.
- `src/styles/interface-motion.css` controls the score bars and chat transitions, including reduced motion.
- `src/features/stage/lib/palette.ts`: the colors.

## Color

| Token      | Use                                            |
| ---------- | ---------------------------------------------- |
| `--ground` | Page background.                               |
| `--ink`    | Text and main buttons.                         |
| `--signal` | Readable accent.                               |
| `--surface`   | Raised surfaces, always mixed with `--ground`. |
| `--ink-soft`   | Secondary text.                                |

Each chapter has its own `--ground` and `--signal` in light and dark. The tokens are registered with `@property`, so they fade together. A test keeps ink at 7:1 or more and signal at 4.5:1 or more on every ground.

## Theme

The header offers Auto, Light and Dark. Auto follows the system, also while the page is open. `public/theme.js` sets the theme before the first paint. `src/lib/theme-controls.ts` binds the controls and notifies the active scene.

## Type

- Display: Anybody Variable, with width 50-150 and weight 100-900.
- Text: Instrument Sans Variable.
- Astro Fonts serves both families from local WOFF2 files. Retain the Fontsource OFL licenses when replacing them.

## Layout

- `--edge` is the side margin and `--bar` is the header height.
- From 900px, text uses the left 47% and the shape uses the right side.
- Below 900px, the shape is on top and the text rises over it. A phone on its side (from 640px wide, at most 480px high) has the two columns.
- Use flex.

## Do not reintroduce

- `.surface-card`, `.section-copy`, `.eyebrow`
- Card grids, numbered section labels, a custom cursor, film grain
- A second canvas

## Before you add something

1. Does the stage already say it? Then do not add another effect.
2. Does it work in both themes, both languages, on touch and with reduced motion?
3. Is the text readable where blocks can pass? Text over the canvas needs free space or a sheet.
