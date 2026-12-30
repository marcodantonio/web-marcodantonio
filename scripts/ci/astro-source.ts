import astro from 'eslint-plugin-astro'
type TemplateNode = {
  start: number
  end: number
  type: string
  openingElement?: { name?: { name?: string }; attributes: unknown[]; end: number }
  closingElement?: { start: number }
}
type Template = {
  result: { ast: unknown }
  walk: (
    ast: unknown,
    inspect: (node: TemplateNode, parents: unknown, context: { skipChildren: () => void }) => void
  ) => void
}

function templateParser() {
  for (const { languageOptions } of astro.configs.base) {
    const parser = languageOptions?.parser
    if (
      parser &&
      typeof parser === 'object' &&
      'parseTemplate' in parser &&
      typeof parser.parseTemplate === 'function'
    ) {
      return parser.parseTemplate as (source: string) => Template
    }
  }
  throw new Error('Missing Astro syntax parser')
}

/** Identical template and script grammar to the outbound audit. Parse errors propagate. */
export const parseComponent = templateParser()
