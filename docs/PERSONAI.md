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

- **Widget**: `components/chapters/ask.tsx` — the `#ask` chapter
- **API route**: `app/api/personai/route.ts` — validates input, calls `answerPersonAIQuestion`
- **Runtime logic**: `lib/personai.ts` — knowledge + prompt + Workers AI call
- **CF binding helper**: `lib/cloudflare.ts` — `getCloudflareContext()` for AI binding
- **Knowledge**: `content/i18n/en.ts`, `content/site.ts`, `content/generated-cv.ts`

## How an answer is made

1. Knowledge documents come from the English dictionary, `content/site.ts` and the CV text
2. All of them go into the prompt. They are small, about 10 KB
3. Phone numbers are removed first
4. Prompt built with `messages` format (system + user) + `response_format: { type: "json_schema" }`
5. Cloudflare Workers AI (`@cf/google/gemma-4-26b-a4b-it`) returns `{ "answer": "..." }`
6. JSON parsed with fallback to raw text

## Language

Language is passed explicitly from the UI (`lang: "it" | "en"`) to the API, then injected into the system message as `"You MUST respond in Italian/English"`. Uses `messages` format for reliable instruction-following.

## Knowledge sources

- `knowledgeDocuments` in `lib/personai.ts`: profile, projects, work and studies, skills, CV
- `content/generated-cv.ts`: rewritten from the PDF before each build

## Update flow

When content changes (CV, projects, bio):

1. Update `content/i18n/` or `content/site.ts`
2. Run: `npm run lint && npm run build`
3. redeploy: `npm run deploy`

## Model

Fixed: `@cf/google/gemma-4-26b-a4b-it`

The model is pinned to keep answers stable across deploys. Cloudflare retires old models: when the chat fails with error 5028, choose a new one from its catalog.
