import { createContext } from 'astro/middleware'
import { onRequest } from '../src/middleware'

/** Render through the project middleware with its runtime context. */
export async function render(request: Request, next: () => Promise<Response>) {
  const context = createContext({ request, defaultLocale: 'it' })
  Object.assign(context.locals, { cfContext: { waitUntil() {}, passThroughOnException() {} } })
  const response = await onRequest(context, next)

  if (!response) {
    throw new Error('Missing middleware response')
  }

  return response
}
