/** The WebMCP fields used by the home page. */
export type ModelContextTool = {
  name: string
  description: string
  inputSchema: { type: 'object'; properties: Record<string, unknown>; required?: string[] }
  execute: (input: Record<string, unknown>) => Promise<string>
  annotations?: { readOnlyHint: boolean; untrustedContentHint: boolean }
}

type ModelContext = {
  registerTool: (tool: ModelContextTool, options: { signal: AbortSignal }) => void
}

function contextOn(host: Document | Navigator) {
  const context = (host as { modelContext?: ModelContext }).modelContext

  return typeof context?.registerTool === 'function' ? context : undefined
}

let active: AbortSignal | undefined

/** One set per page. Only the caller that registered it can dispose of it. */
export function registerModelTools(createTools: () => readonly ModelContextTool[]) {
  if (active && !active.aborted) {
    return
  }

  const context = contextOn(document) ?? contextOn(navigator)

  if (!context) {
    return
  }

  const tools = createTools()
  const controller = new AbortController()
  const { signal } = controller
  const stop = () => controller.abort()

  try {
    for (const tool of tools) {
      context.registerTool(tool, { signal })
    }
  } catch {
    // A name can already belong to another provider. Undo only our registrations.
    stop()

    return
  }

  active = signal
  window.addEventListener(
    'pagehide',
    (event) => {
      if (!event.persisted) {
        stop()
      }
    },
    { signal }
  )

  return stop
}
