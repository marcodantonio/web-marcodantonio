# Component Catalog

## Stage (`src/features/stage/`)

- `scene.tsx`: the canvas with everything that reads it, around `main`. The home page and the 404 page use it.
- `stage.tsx`: the fixed 3D canvas. Mount it once, through `scene.tsx`. The `word` prop replaces the greeting.
- `elastic-title.tsx`: chapter title. Props: `text`, optional `id`.
- `detector.tsx`: detection box for hovered controls. Mouse only.

```tsx
<ElasticTitle id="about-title" text={t.about.title} />
```

## Chapters (`src/features/home/`)

| File             | Content                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `hero.tsx`       | Name, roles, contact and CV actions.                                                                                            |
| `about.tsx`      | Bio, and the photo when the stage cannot draw.                                                                                  |
| `projects.tsx`   | Five projects. The canvas shows the world of the active one, and a list below jumps between them.                               |
| `taste-demo.tsx` | Small recommender inside its project. The page says that its weights are made up.                                               |
| `path.tsx`       | Work and studies on one timeline. It shows everything that runs at the date of the gate, which the scroll or the pointer moves. |
| `skills.tsx`     | Skills by category, linked both ways to the canvas.                                                                             |
| `ask.tsx`        | The personAI chat announces each reply in a live log while the waiting dots fade out.                                           |
| `contact.tsx`    | Email form and social links. Sonner shows the result in the current language and theme. An error keeps the draft.               |

A chapter is a `section` with `data-chapter`. Its text sits in `data-part="sheet"`: one column on desktop, on the side that `data-side` names, and a sheet over the canvas below 900px. An element with `data-group={n}` lights part `n` of the shape when it is near the middle of the screen or hovered. `data-skill={n}` links a list entry to its part on the canvas. The engine adds `data-lit` when it is in focus.

## Shell

- `descent.tsx`: the way between the site and the map, with the preloader of the map.
- `header.tsx`: section links, language switch, theme switch. Below 1120px the links move to a full-screen menu, a native popover.
- `stage/purse.tsx`: counter of the coins from broken crates. It shows for a moment after each coin.
- `footer.tsx`, `site-content.tsx`, `site-shell.tsx`: page frame.
- `src/layouts/document.astro` sets the `html`, `head` and `body` of every page.
- `consent.tsx` asks for consent in a native popover. The footer opens it again. Tracking requires [one valid consent cookie](./STATISTICS.md#consent) set to `yes`.
- `explore/explore.tsx`: the page of the map. The location and map sit at the top left and right. The stick sits at the bottom left, beside the tools.
- `explore/toolbar.tsx`: the five tools: map, missions, photo, sounds, help. New tools go here, never in a second bar.
- `explore/places.tsx`: the nine places. They show only with the open map, or without 3D.
- `explore/status.tsx`: the name of the place and the mission that runs. `explore/place-card.tsx`: the full card. It opens after a quick trip, with a click, or with I. Walking into a place never opens it.
- `explore/hud.tsx`: the running game at the top, and hints and the action button above the tools.
- `explore/drawer.tsx`: the popover of `explore/missions.tsx` and `explore/help.tsx`. The help also has the links of the footer, which the map does not show.
- `explore/modal.tsx`: the dialog of `explore/result.tsx`, `explore/mission-end.tsx` and `explore/photo.tsx`. `explore/scores.tsx`: the shared lists.
- `privacy.tsx`: the privacy page of both languages.
- `missing.tsx`, `crash.tsx`: 404 page and error page.
- `site-shell.tsx` loads `smooth-scroll.tsx` only when reduced motion is off. Lenis glides to a nearby chapter and jumps to a distant one.
- `guard.tsx` loads the Turnstile script through `src/lib/turnstile.ts` on focus or submission. Each form has its own widget and requests a fresh token for each submission.
- `webmcp-tools.tsx` registers tools on `/` and `/en` only. `src/lib/model-context.ts` tries `document.modelContext` first, then `navigator.modelContext`. Leaving the home page releases the registrations.

## Rules

- Use `data-part`, `data-chapter` and ARIA states in the [stylesheets](./DESIGN-SYSTEM.md#files). Do not add classes or inline styles.
- Every visible string comes from `src/i18n/`.
