# Component Catalog

## Stage (`src/features/stage/`)

- `src/components/scene.astro`: the canvas with everything that reads it, around `main`. The home page and the 404 page use it.
- `stage.ts`: the fixed 3D canvas. Mount it once, through `src/components/scene.astro`. The missing scene uses a fixed greeting.
- `elastic-title.astro`: chapter title. Props: `text`, `id`.
- `detector.ts`: detection box for hovered controls. Mouse only.

```astro
<ElasticTitle id="about-title" text={t.about.title} />
```

## Chapters (`src/features/home/`)

| File             | Content                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `hero.ts`       | Name, roles, contact and CV actions.                                                                                            |
| `biography.astro`      | Bio, and the photo when the stage cannot draw.                                                                                  |
| `projects.ts`   | Five projects. The canvas shows the world of the active one, and a list below jumps between them.                               |
| `taste-demo.ts` | Small recommender inside its project. The page says that its weights are made up.                                               |
| `path.ts`       | Work and studies on one timeline. It shows everything that runs at the date of the gate, which the scroll or the pointer moves. |
| `skill-list.astro`     | Skills by category, linked both ways to the canvas.                                                                             |
| `ask.ts`        | The personAI chat announces each reply in a live log while the waiting dots fade out.                                           |
| `contact.ts`    | Email form with links from the static `social-links.astro` slot. A native toast announces the result in the current language. Errors keep the draft.                |

A chapter is a `section` with `data-chapter`. Its text sits in `data-part="sheet"`: one column on desktop, on the side that `data-side` names, and a sheet over the canvas below 900px. An element with `data-group={n}` lights part `n` of the shape when it is near the middle of the screen or hovered. `data-skill={n}` links a list entry to its part on the canvas. The engine adds `data-lit` when it is in focus.

## Shell

- `descent.ts`: the way between the site and the map, with the preloader of the map.
- `header.ts`: section links, language switch, theme switch. Below 1120px the links move to a full-screen menu, a native popover.
- `stage/stage.ts`: counter of the coins from broken crates. It shows for a moment after each coin.
- `footer.astro`, `src/features/home/home.astro`, `site-shell.astro`: page frame.
- `src/layouts/document.astro` sets the `html`, `head` and `body` of every page.
- `consent.ts` asks for consent in a native popover. The footer opens it again. Tracking requires [one valid consent cookie](./STATISTICS.md#consent) set to `yes`.
- The map markup in src/features/explore/explore.astro includes nine places, the toolbar, mission controls, help and the fallback image template. The adjacent explore.ts binds the engine and restores the active controls after a language change.
- Place cards in place-card.astro receive focus after a quick trip or an explicit request. Walking by a place only shows its name. The HUD in hud.ts updates race and dance progress.
- Native dialogs in dialogs.ts show photographs, results and mission summaries. scores.ts owns leaderboard requests.
- The missing page uses the shared stage with the fixed word 404. The shell includes a recovery view with a reload action.
- src/layouts/site.ts binds src/lib/chapter-links.ts, which moves between the chapters.
- `guard.ts` loads the Turnstile script through `src/lib/turnstile.ts` on focus or submission. Each form has its own widget and requests a fresh token for each submission.
- `webmcp-tools.ts` registers tools on `/` and `/en` only. `src/lib/model-context.ts` tries `document.modelContext` first, then `navigator.modelContext`. Leaving the home page releases the registrations.

## Rules

- Use `data-part`, `data-chapter` and ARIA states in the [stylesheets](./DESIGN-SYSTEM.md#files). Do not add classes or inline styles.
- Every visible string comes from `src/i18n/`.
