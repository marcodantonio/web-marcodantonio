# Visit statistics

The site counts visits, views and clicks in its own Cloudflare D1 database. Nothing of it starts before the visitor says yes. Cloudflare Web Analytics is separate: Cloudflare adds it to each page without cookies, and the privacy page says so.

## What it saves

| Event | Meaning |
|---|---|
| `open` | A page opened, with the site that sent the visitor or the `utm_source` of the link |
| `view` | Seconds on a chapter or a project. The count stops after 60 seconds without activity, or in a hidden tab |
| `click` | A link (its address), a button (its English text) or the 3D scene |

Each row also has the page, language, theme, device type, country and two random codes: `visitor` (six months) and `visit` (30 minutes). It has no name, no IP address and no typed text. A row lives for 12 months.

## Consent

- `components/consent.tsx` asks once and writes the cookie `consent` for six months. "Cookie" in the footer opens it again.
- `/api/visits` refuses a batch without `consent=yes`, so the rule does not depend on the page alone.
- A change from yes to no deletes the rows of that visitor and both codes.
- When you save something new, update the text of `privacy` in both languages first.

## Local use

Create the table once, then restart `npm run dev`:

```bash
npx wrangler d1 migrations apply VISITS --local
```

Say yes on the page, click around for 15 seconds, then read the report:

```bash
npm run stats -- --local
```

## Online use

The database is `db-prod-marcodantonio`. After a new file in `db/migrations`, update its tables before the deploy:

```bash
npx wrangler d1 migrations apply VISITS --remote
```

Read the report of the last 30 days. The console of D1 in the Cloudflare dashboard also accepts the queries of `db/report.sql`.

```bash
npm run stats -- --remote
```

## The page without 3D

The stage draws a simple 2D version when the browser has no WebGL. To see it, open a separate Chrome window without WebGL:

```bash
open -na "Google Chrome" --args --user-data-dir=/tmp/no-3d --disable-3d-apis http://localhost:3021
```
