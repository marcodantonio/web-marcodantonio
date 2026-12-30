/** The text of an answer. The models do not agree on its shape. */
export function readWorkersAIResponse(result: unknown) {
  if (typeof result === 'string') {
    return result
  }

  const r = result as Record<string, unknown>
  // Newer models answer in the OpenAI chat format.
  const choices = r?.choices as Array<{ message?: { content?: unknown } }> | undefined

  if (typeof choices?.[0]?.message?.content === 'string') {
    return choices[0].message.content
  }

  if (r?.response && typeof r.response === 'object') {
    return JSON.stringify(r.response)
  }

  if (Array.isArray(r?.output)) {
    const blocks: string[] = []

    for (const block of r.output as unknown[]) {
      if (!block || typeof block !== 'object') {
        return ''
      }

      const content = 'content' in block ? block.content : ''

      if (typeof content !== 'string') {
        return ''
      }

      blocks.push(content)
    }

    return blocks.join('\n')
  }

  if (typeof r?.response === 'string') {
    return r.response
  }

  return ''
}
