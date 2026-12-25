# Quality checklist

State on 2026-12-23. Measured on the production build in Chrome, unless a line says something else.

## Search engines and sharing

| Item | State |
|---|---|
| Title, description, canonical, `hreflang` | One set for each language |
| Sitemap | Five pages, with language links |
| Structured data | `Person`, `WebSite` and `ProfilePage` in one graph |
| Crawlers | They stay on the page that they ask for. No redirect by country |
| 404 | Status 404, `noindex`, own title, no canonical |
| Social picture | Photo of the home page in each language, 1200 x 630 |
| Icons | SVG, ICO, Apple, 192 and 512 px, manifest |

## Accessibility

| Item | State |
|---|---|
| Automatic test (axe, WCAG 2.2 AA) | 0 problems on `/`, `/en`, phone, 404 and `/docs/api`, light and dark |
| Keyboard | Skip link, visible focus, native menu |
| Reduced motion | Still stage, no pinning. It also reacts while the page is open |
| More contrast, forced colors | Edges on surfaces, no soft text |
| Zoom | No sideways scroll from 320 to 2560 px |
| Without scripts | All text and the photo are visible |
| Without WebGL | A simple 2D version of every drawing, without console errors |

## Speed

| Item | State |
|---|---|
| Sharp screens | Canvas up to 2x. Icons are SVG |
| Slow device | Fewer pixels, then no shadows |
| Hidden tab | The stage stops |
| Fonts | Self-hosted, two files, preloaded |
| Slow 4G with a slow processor | Largest text at about 0.8 s, about 630 KB in total (before Astro; the code is now 86 KB smaller) |
| Layout shift | 0 on desktop and phone |
| Cache | One year for built files, one week for icons and the portrait (`public/_headers`) |
- The explore map is one file of 5.3 MB. It has only the faces that a camera can see from any side, and its light is baked, so there are no textures and no shadows to compute.
- The sounds of the map are computed in the browser, so there is nothing to download. A visitor who is alone sends one message every 25 seconds, and the server can sleep.

## Safety and care

| Item | State |
|---|---|
| Headers | Content policy, HSTS, no frames, no sensors |
| Forms | Anti-bot check, request limit, own-origin check, errors in both languages |
| Privacy | Statistics only after a yes, own database, no advertising. A later no deletes the rows. See [STATISTICS.md](./STATISTICS.md) |
| Error page | Same style, without the stage |
| CV download | The copy on the site answers when GitHub does not |
| Print | Black on white, only the text |

## Open

- `public/portrait.jpg` is 730 px wide. It shows only when the stage cannot draw. The 3D face uses the same photo.
- No test on a real phone or with a real screen reader yet.
