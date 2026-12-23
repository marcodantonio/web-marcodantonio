import { dictionary, type Lang } from "@/content/i18n";
import { generatedCvText } from "@/content/generated-cv";
import { projectTags, siteProfile, skillGroups, socialLinks } from "@/content/site";
import {
  getCloudflareRuntimeEnv,
  readWorkersAIResponse,
  type WorkersAIResult,
} from "@/lib/cloudflare";

type KnowledgeDocument = { title: string; content: string };

type PersonAIAnswer = {
  answer: string;
  provider: "workers-ai";
  model: string;
  sources: string[];
};

const DEFAULT_WORKERS_AI_MODEL = "@cf/google/gemma-4-26b-a4b-it";
const DEFAULT_WORKERS_AI_MAX_TOKENS = 700;
const DEFAULT_WORKERS_AI_TEMPERATURE = 0.2;

const { projects, path } = dictionary.en;

/** The assistant reads the same texts as the visitor, so the two never disagree. */
const knowledgeDocuments: KnowledgeDocument[] = [
  {
    title: "Profile",
    content: [
      `${siteProfile.name} is based in ${siteProfile.location}.`,
      `Job title: ${siteProfile.jobTitle}`,
      `Focus: ${siteProfile.focus}`,
      `Availability: ${siteProfile.availability}`,
      `Contact email: ${siteProfile.email}`,
      ...socialLinks.map(({ label, href }) => `${label}: ${href}`),
    ].join("\n"),
  },
  {
    title: "Projects",
    content: projects.items.map(({ title, description, role, output }, i) =>
      `${title}\n${description}\nRole: ${role}\nOutcome: ${output}\nStack: ${projectTags[i].join(", ")}`).join("\n\n"),
  },
  {
    title: "Work and studies",
    content: Object.values(path.items).map(({ title, where, when, text }) => `${title} | ${where} | ${when}\n${text}`).join("\n\n"),
  },
  {
    title: "Skills",
    content: skillGroups.map(({ category, skills }) => `${category}: ${skills.join(", ")}`).join("\n"),
  },
  { title: "CV", content: generatedCvText },
];

/** Everything the assistant knows. It is small enough to send whole. Phone numbers stay private. */
const context = knowledgeDocuments
  .map((document) => `## ${document.title}\n${document.content}`)
  .join("\n\n")
  .replace(/\s*\|?\s*\+\d[\d .()-]{7,}\d/g, "");

// The structured shape we expect from the model.
type PersonAIResponse = { answer: string };

const LANG_LABEL: Record<Lang, string> = {
  it: "Italian",
  en: "English",
};

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

function buildMessages(question: string, lang: Lang): ChatMessage[] {
  const language = LANG_LABEL[lang];

  const system = [
    "You are Marco.AI, a digital assistant on Marco D'Antonio's portfolio website.",
    "You are speaking with recruiters, collaborators, and visitors who want to learn about Marco.",
    "",
    "Rules (follow strictly):",
    "- Always refer to Marco in the third person ('Marco has...', 'He worked on...').",
    "- Never address the user as 'Marco'. Never speak as if you are Marco.",
    "- Only use facts from the context below. Do not invent anything.",
    "- If the context is insufficient, say so briefly.",
    "- Answer in 60 words or less. Give the most relevant facts, not full lists.",
    "- Write plain text without Markdown. Put each item of a list on its own line, after a hyphen.",
    "- Do not mention being an AI, model, or assistant.",
    `- You MUST respond in ${language}. This is mandatory.`,
    "",
    "Output format: respond with a JSON object matching this schema exactly:",
    '{ "answer": "<your response here>" }',
    "",
    "Context about Marco:",
    context,
  ].join("\n");

  return [
    { role: "system", content: system },
    { role: "user", content: question },
  ];
}

function parseStructuredResponse(raw: string): string {
  // 1. Standard JSON parse — expected path with json_schema structured output.
  try {
    const parsed = JSON.parse(raw) as Partial<PersonAIResponse>;
    if (typeof parsed.answer === "string" && parsed.answer.trim()) {
      return parsed.answer.trim();
    }
  } catch { /* fall through */ }

  // 2. Truncated JSON — max_tokens cut the response mid-string.
  //    Extract everything after "answer": " and unescape JSON sequences.
  const truncated = raw.match(/"answer"\s*:\s*"([\s\S]+)/);
  if (truncated) {
    let text = truncated[1];
    text = text.replace(/"\s*\}?\s*$/, "")
               .replace(/\\n/g, "\n")
               .replace(/\\t/g, "\t")
               .replace(/\\"/g, '"')
               .replace(/\\\\/g, "\\");
    if (text.trim()) return text.trim();
  }

  // 3. Last resort: raw text (e.g. plain-text response without JSON wrapper).
  return raw.trim();
}

export async function answerPersonAIQuestion(question: string, lang: Lang): Promise<PersonAIAnswer> {
  const { AI } = await getCloudflareRuntimeEnv();

  if (!AI) {
    throw new Error(
      "Cloudflare AI binding not available. " +
      "Use `npm run preview` to test personAI locally with full CF Workers bindings."
    );
  }

  const model = DEFAULT_WORKERS_AI_MODEL;
  const messages = buildMessages(question, lang);

  // Cloudflare Workers AI uses "json_schema" (not "json_object") for structured output.
  const result = (await AI.run(model, {
    messages,
    max_tokens: DEFAULT_WORKERS_AI_MAX_TOKENS,
    temperature: DEFAULT_WORKERS_AI_TEMPERATURE,
    // Thinking tokens would use up the answer's budget.
    chat_template_kwargs: { enable_thinking: false },
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "PersonAIResponse",
        schema: {
          type: "object",
          properties: {
            answer: { type: "string", description: "The response to the user's question about Marco." },
          },
          required: ["answer"],
          additionalProperties: false,
        },
      },
    },
  })) as WorkersAIResult | string;

  // The chat shows plain text, so leftover Markdown marks must go.
  const answer = parseStructuredResponse(readWorkersAIResponse(result)).replace(/\*\*/g, "").replace(/^\s*\* +/gm, "- ");

  return {
    answer,
    provider: "workers-ai",
    model,
    sources: knowledgeDocuments.map((document) => document.title),
  };
}
