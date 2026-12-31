import { logFailure } from '../lib/safe-log'
import { failure, json } from '../lib/http-response'
import { limitFailure } from '../lib/rate-limit-http'
import { readJsonObject } from '../lib/bounded-input'
import { en } from '@/i18n/en'
import { locale, type Language } from '@/i18n/locales'
import type { ErrorCode } from '@/i18n/resources'
import { projectTags, siteProfile, skillGroups, socialLinks } from '@/site'
import { generatedCvText } from './cv-text'
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from '../lib/security'
import { verifyTurnstile } from '../lib/turnstile'
import { challengeFailure } from '../lib/turnstile-response'
import { validateString } from '../lib/validate'
import { readWorkersAIResponse } from '../lib/workers-ai'

type KnowledgeDocument = { title: string; content: string }

type PersonAIAnswer = {
  answer: string
  provider: 'workers-ai'
  model: string
  sources: string[]
}

const DEFAULT_WORKERS_AI_MODEL = '@cf/google/gemma-4-26b-a4b-it'
const DEFAULT_WORKERS_AI_MAX_TOKENS = 700
const DEFAULT_WORKERS_AI_TEMPERATURE = 0.2

const { projects, path } = en

/** The assistant reads the same texts as the visitor, so the two never disagree. */
const knowledgeDocuments: KnowledgeDocument[] = [
  {
    title: 'Profile',
    content: [
      `${siteProfile.name} is based in ${siteProfile.location}.`,
      `Job title: ${siteProfile.jobTitle}`,
      `Focus: ${siteProfile.focus}`,
      `Availability: ${siteProfile.availability}`,
      `Contact email: ${siteProfile.email}`,
      ...socialLinks.map(({ label, href }) => `${label}: ${href}`),
    ].join('\n'),
  },
  {
    title: 'Projects',
    content: projects.items
      .map(
        ({ title, description, role, output }, i) =>
          `${title}\n${description}\nRole: ${role}\nOutcome: ${output}\nStack: ${(projectTags[i] ?? []).join(', ')}`
      )
      .join('\n\n'),
  },
  {
    title: 'Work and studies',
    content: Object.values(path.items)
      .map(({ title, where, when, text }) => `${title} | ${where} | ${when}\n${text}`)
      .join('\n\n'),
  },
  {
    title: 'Skills',
    content: skillGroups.map(({ category, skills }) => `${category}: ${skills.join(', ')}`).join('\n'),
  },
  { title: 'CV', content: generatedCvText },
]

/** Everything the assistant knows. It is small enough to send whole. */
const context = knowledgeDocuments.map((document) => `## ${document.title}\n${document.content}`).join('\n\n')

const LANG_LABEL: Record<Language, string> = {
  it: 'Italian',
  en: 'English',
}

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

function buildMessages(question: string, lang: Language): ChatMessage[] {
  const language = LANG_LABEL[lang]

  const system = [
    "You are Marco.AI, a digital assistant on Marco D'Antonio's portfolio website.",
    'You are speaking with recruiters, collaborators, and visitors who want to learn about Marco.',
    '',
    'Rules (follow strictly):',
    "- Always refer to Marco in the third person ('Marco has...', 'He worked on...').",
    "- Never address the user as 'Marco'. Never speak as if you are Marco.",
    '- Only use facts from the context below. Do not invent anything.',
    '- If the context is insufficient, say so briefly.',
    '- Answer in 60 words or less. Give the most relevant facts, not full lists.',
    '- Write plain text without Markdown. Put each item of a list on its own line, after a hyphen.',
    '- Do not mention being an AI, model, or assistant.',
    `- You MUST respond in ${language}. This is mandatory.`,
    '',
    'Output format: respond with a JSON object matching this schema exactly:',
    '{ "answer": "<your response here>" }',
    '',
    'Context about Marco:',
    context,
  ].join('\n')

  return [
    { role: 'system', content: system },
    { role: 'user', content: question },
  ]
}

function parseStructuredResponse(raw: string): string {
  const text = raw.trim()

  try {
    const parsed: unknown = JSON.parse(text)

    if (typeof parsed === 'object') {
      return parsed !== null && 'answer' in parsed && typeof parsed.answer === 'string' ? parsed.answer.trim() : ''
    }
  } catch {
    // At the token limit, keep complete JSON escapes up to the first unescaped quote.
    const partial = /"answer"\s*:\s*"((?:[^"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*)/u.exec(text)?.[1]

    if (partial !== undefined) {
      // Some providers split the answer across blocks with literal line breaks.
      const escaped = partial.replaceAll(/\p{Cc}/gu, (char) => JSON.stringify(char).slice(1, -1))
      const answer: string = JSON.parse(`"${escaped}"`)

      return answer.trim()
    }

    if (text.startsWith('{')) {
      return ''
    }
  }

  return text
}

async function answerQuestion(question: string, lang: Language, AI: Env['AI']): Promise<PersonAIAnswer> {
  const model = DEFAULT_WORKERS_AI_MODEL
  const messages = buildMessages(question, lang)

  // Cloudflare Workers AI uses "json_schema" (not "json_object") for structured output.
  const result: unknown = await AI.run(model, {
    messages,
    max_tokens: DEFAULT_WORKERS_AI_MAX_TOKENS,
    temperature: DEFAULT_WORKERS_AI_TEMPERATURE,
    // Thinking tokens would use up the answer's budget.
    chat_template_kwargs: { enable_thinking: false },
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'PersonAIResponse',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string', description: "The response to the user's question about Marco." },
          },
          required: ['answer'],
          additionalProperties: false,
        },
      },
    },
  })

  // The chat shows plain text, so leftover Markdown marks must go.
  const answer = parseStructuredResponse(readWorkersAIResponse(result))
    .replaceAll('**', '')
    .replaceAll(/^\s*\* +/gm, '- ')
    .trim()

  return {
    answer,
    provider: 'workers-ai',
    model,
    sources: knowledgeDocuments.map((document) => document.title),
  }
}

const refuse = (code: ErrorCode, status: number, headers?: HeadersInit) => failure(code, status, headers)

/** The chat about Marco. */
export async function askPersonAI(request: Request, env: Env): Promise<Response> {
  const { headers } = request

  try {
    if (!isTrustedOrigin(getRequestOrigin(headers), headers.get('host'))) {
      return refuse('security', 403)
    }

    const { allowed, retryAfterSeconds } = consumeRateLimit(`personai:${getClientFingerprint(headers)}`, {
      limit: 8,
      windowMs: 5 * 60 * 1000,
    })

    if (!allowed) {
      return limitFailure(retryAfterSeconds)
    }

    const body = await readJsonObject(request, 32 * 1024)

    if (!body) {
      return refuse('invalid', 400)
    }

    const { question, lang, turnstileToken } = body

    const proof = await verifyTurnstile(turnstileToken, env, request, 'personai')
    const unproven = challengeFailure(proof, 'security')

    if (unproven) {
      return unproven
    }

    if (!validateString(question, 500)) {
      return refuse('invalid', 400)
    }

    const result = await answerQuestion(question, locale.isLocale(lang) ? lang : 'it', env.AI)

    return result.answer ? json(result) : refuse('failed', 500)
  } catch {
    logFailure('personai: request failed')

    return refuse('failed', 500)
  }
}
