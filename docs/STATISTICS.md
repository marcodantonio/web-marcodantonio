# Visit statistics

The site counts visits, views and clicks in Cloudflare D1 only after consent. The privacy page describes Cloudflare Web Analytics separately.

## What it saves

| Event   | Meaning                                                                                                   |
| ------- | --------------------------------------------------------------------------------------------------------- |
| `open`  | A page opened. The source comes from `utm_source` or the referring host.                                  |
| `view`  | Seconds on a chapter or a project. The count stops after 60 seconds without activity, or in a hidden tab. |
| `click` | A public link target, a button label in English or the 3D scene. Clicks in the consent panel are ignored. |

Each row also has the page, language, theme, device type, country and two random codes: `visitor` (six months) and `visit` (30 minutes). It has no name, no IP address and no typed text. A row lives for 12 months.

The browser filters events before sending them. It sends only the origin in the referrer header. The Worker checks events again before writing to D1.

- `worker/modules/visit-source.ts` keeps known public labels and referring hosts. Unknown sources become `other`.
- `worker/modules/visit-click.ts` keeps known pages, chapters, projects and public links. It removes query strings and keeps only known navigation anchors. Email links become `mailto` and temporary download links become `blob`. Unknown paths become `other`.
- `scripts/visits-report.sql` filters older rows before grouping them. An empty source appears as `direct`.

## Consent

- `src/components/consent.ts` asks once. `src/lib/consent-state.ts` saves the choice for 180 days and watches for changes across tabs. "Cookie" in the footer reopens the question.
- The browser and Worker share `src/lib/consent-policy.ts`. Tracking requires a single `consent=yes` cookie. Missing, invalid or duplicate consent cookies block tracking, even if both copies say `yes`. The Worker rejects these batches with `403 no_consent` on `POST /api/visits`.
- Changing yes to no stops tracking and discards unsent events. `DELETE /api/visits` removes the visitor's rows before clearing both identifiers. If deletion fails, the Worker keeps the identifiers for a retry. Web Locks serialize sends and deletions across tabs where available.
- `worker/modules/visit-http.ts` answers both methods. Success is 204. Errors are `wrong_origin` (403), `no_consent` (403), `validation_error` (400), `payload_too_large` (413, over 32 KiB), `rate_limited` (429) and `service_unavailable` (503).
- The Worker accepts only identifiers in its own format. A `visit` counts only together with a valid `visitor`. Other values are replaced and never reach D1.
- Cloudflare applies separate limits to `POST` and `DELETE`. Both methods also share a per-client counter in each Worker isolate.
- When you save something new, update the text of `privacy` in both languages first.

## Local use

Apply the local D1 migrations, then restart `npm run dev`.

```bash
npm run db:migrate:local
```

Say yes on the page, click around for 15 seconds, then read the local report.

```bash
npm run stats -- --local
```

## Online use

The database is `db-prod-marcodantonio`. A release applies the new files of `migrations`.

`npm run stats` defaults to remote D1. The report shows the last 30 days and prints only after all four queries succeed. The D1 console also accepts the queries in `scripts/visits-report.sql`.

```bash
npm run stats -- --remote
```

## The page without 3D

The stage draws a simple 2D version when the browser has no WebGL. To see it, open a separate Chrome window without WebGL:

```bash
open -na "Google Chrome" --args --user-data-dir=/tmp/no-3d --disable-3d-apis http://localhost:3000
```
