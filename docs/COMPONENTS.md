# Component Catalog

## Stage (`src/components/stage/`)

- `scene.tsx`: the canvas with everything that reads it, around `main`. The home page and the 404 page use it.
- `stage.tsx`: the fixed 3D canvas. Mount it once, through `scene.tsx`. The `word` prop replaces the greeting.
- `elastic-title.tsx`: chapter title. Props: `text`, optional `id`.
- `detector.tsx`: detection box for hovered controls. Mouse only.

```tsx
<ElasticTitle id="about-title" text={t.about.title} />
```

## Chapters (`src/components/chapters/`)

| File | Content |
|---|---|
| `hero.tsx` | Name, roles, contact and CV actions |
| `about.tsx` | Bio, and the photo when the stage cannot draw |
| `projects.tsx` | Five projects. The canvas shows the world of the active one, and a list below jumps between them |
| `taste-demo.tsx` | Small recommender inside its project. The page says that its weights are made up |
| `path.tsx` | Work and studies on one timeline. It shows everything that runs at the date of the gate, which the scroll or the pointer moves |
| `skills.tsx` | Skills by category, linked both ways to the canvas |
| `ask.tsx` | personAI chat |
| `contact.tsx` | Email form and social links |

A chapter is a `section` with `data-chapter`. Its text sits in `data-part="sheet"`: one column on desktop, on the side that `data-side` names, and a sheet over the canvas below 900px. An element with `data-group={n}` lights part `n` of the shape when it is near the middle of the screen or hovered. `data-skill={n}` links a list entry to its part on the canvas. The engine adds `data-lit` when it is in focus.

## Shell

- `descent.tsx`: the way between the site and the map, with the preloader of the map.
- `header.tsx`: section links, language switch, theme switch. Below 1120px the links move to a full-screen menu, a native popover.
- `stage/purse.tsx`: counter of the coins from broken crates. It shows for a moment after each coin.
- `footer.tsx`, `site-content.tsx`, `site-shell.tsx`: page frame.
- `site-document.tsx`: `html`, `head` and `body` of every page.
- `consent.tsx`: the cookie question, a native popover. The footer opens it again. Tracking starts only after a yes.
- `explore/explore.tsx`: the page of the map. Each corner has one job: where you are at the top left, the small map at the top right, the stick at the bottom left, and the tools at the bottom.
- `explore/toolbar.tsx`: the five tools: map, missions, photo, sounds, help. New tools go here, never in a second bar.
- `explore/places.tsx`: the nine places. They show only with the open map, or without 3D.
- `explore/status.tsx`: the name of the place and the mission that runs. `explore/place-card.tsx`: the full card. It opens after a quick trip, with a click, or with I. Walking into a place never opens it.
- `explore/hud.tsx`: the running game at the top, and hints and the action button above the tools.
- `explore/drawer.tsx`: the popover of `explore/missions.tsx` and `explore/help.tsx`. The help also has the links of the footer, which the map does not show.
- `explore/modal.tsx`: the dialog of `explore/result.tsx`, `explore/mission-end.tsx` and `explore/photo.tsx`. `explore/scores.tsx`: the shared lists.
- `privacy.tsx`: the privacy page of both languages.
- `missing.tsx`, `crash.tsx`: 404 page and error page.
- `smooth-scroll.tsx`: Lenis and anchor clicks: a glide to a neighbor, a jump to a far chapter.
- `guard.tsx`: invisible Turnstile check, shared by the chat and the email form. It waits until the widget is ready before it runs.
- `webmcp-tools.tsx`: browser tools for agents.

## Rules

- Style with `data-part`, `data-chapter` and ARIA states in `src/styles/site.css`. Do not add classes or inline styles.
- Every visible string comes from `src/i18n/`.
