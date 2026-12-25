# personAI

## Product intent

personAI is a chat widget in the hero section. It answers questions about Marco for recruiters, collaborators, and visitors — not a technical AI demo.

The user-facing promise: ask anything about Marco's experience, skills, projects, or availability.

## UX rules

- Speak in third person about Marco ("Marco has...", "He worked on...")
- Never address the user as "Marco"
- Keep the tone factual and concise
- No technical AI jargon in UI copy
- Prefer example chips over system claims

## Technical implementation

- **Widget**: `src/features/home/ask.tsx` — the `#ask` chapter
- **API route**: `worker/modules/personai.ts` — checks the question, builds the prompt with all the knowledge and calls the model
- **Model answer**: `worker/lib/workers-ai.ts` — reads the answer of the model
- **Knowledge**: `src/i18n/en.ts`, `src/site.ts`, `worker/modules/cv-text.ts`

## How an answer is made

1. Knowledge documents come from the English dictionary, `src/site.ts` and the CV text
2. All of them go into the prompt. They are small, about 10 KB
3. Phone numbers are removed first
4. Prompt built with `messages` format (system + user) + `response_format: { type: "json_schema" }`
5. Cloudflare Workers AI (`@cf/google/gemma-4-26b-a4b-it`) returns `{ "answer": "..." }`
6. JSON parsed with fallback to raw text

## Language

Language is passed explicitly from the UI (`lang: "it" | "en"`) to the API, then injected into the system message as `"You MUST respond in Italian/English"`. Uses `messages` format for reliable instruction-following.

## Knowledge sources

- `knowledgeDocuments` in `worker/modules/personai.ts`: profile, projects, work and studies, skills, CV
- `worker/modules/cv-text.ts`: rewritten from the PDF by each release

## Update flow

When content changes (CV, projects, bio):

1. Update `src/i18n/` or `src/site.ts`
2. Run: `npm run check`
3. Release: see the [README](../README.md)

## Model

Fixed: `@cf/google/gemma-4-26b-a4b-it`

The model is pinned to keep answers stable across deploys. Cloudflare retires old models: when the chat fails with error 5028, choose a new one from its catalog.
