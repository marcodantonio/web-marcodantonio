# personAI

## Product intent

The `#ask` chapter lets recruiters, collaborators and visitors ask questions about Marco.

Visitors can ask about Marco's experience, skills, projects or availability.

## UX rules

- Speak in third person about Marco ("Marco has...", "He worked on...")
- Never address the user as "Marco"
- Keep the tone factual and concise
- No technical AI jargon in UI copy
- Prefer example chips over system claims

## Technical implementation

- `src/features/home/ask.ts` requests a fresh Turnstile token through `src/components/guard.ts` before each question. If the check fails, the chat shows a localized error and skips the API call.
- `worker/modules/personai.ts` verifies the token, checks the question, builds the prompt with all the knowledge and calls the model.
- `worker/lib/workers-ai.ts` reads the model response.
- The sources are `src/i18n/en.ts`, `src/site.ts` and `worker/modules/cv-text.ts`.

## How an answer is made

1. Knowledge documents come from the English dictionary, `src/site.ts` and the CV text
2. All of them go into the prompt. They are small, about 10 KB
3. Prompt built with `messages` format (system + user) + `response_format: { type: "json_schema" }`
4. Cloudflare Workers AI (`@cf/google/gemma-4-26b-a4b-it`) returns `{ "answer": "..." }`
5. The Worker reads `answer` or accepts a plain text reply. If the model truncates the JSON, the Worker keeps the readable part of `answer`. Unknown model envelopes and non-text output blocks return the same `failed` error as an empty answer. The Worker never coerces provider objects into display text.

## Language

Each request includes `lang` (`it` or `en`). The Worker tells the model which language to use in the system message.

## Knowledge sources

- `knowledgeDocuments` in `worker/modules/personai.ts`: profile, projects, work and studies, skills, CV
- `worker/modules/cv-text.ts` holds the last usable English CV text.

At release time, `scripts/sync-personai-knowledge.mjs` looks up the latest
commit on `main` that changed `dist/single-column/cv-en.pdf` in the curriculum
repository. It fetches eight English content modules from that same commit.
The reader accepts only the expected LaTeX records. A malformed record or
incomplete CV stops the refresh before replacement. If the template changes,
update the reader and its fixtures together.

A network outage, temporary server error or rate limit triggers a warning.
The release can continue with the existing module only if it passes validation.
This copy can be older than the downloadable PDF. The download routes and
the local build do not depend on the refresh.

## Update flow

Follow these steps when the CV, projects or bio change.

1. Update `src/i18n/` or `src/site.ts`
2. Run `npm run verify:local`.
3. Follow the [release procedure](../README.md#release).

## Model

Fixed: `@cf/google/gemma-4-26b-a4b-it`

The model is pinned to keep answers stable across deploys. Cloudflare retires old models: when the chat fails with error 5028, choose a new one from its catalog.
