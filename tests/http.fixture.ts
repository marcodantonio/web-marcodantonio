import { createContext } from 'astro/middleware'
import { onRequest } from '../src/middleware'

/** Render through the project middleware with its runtime context. */
export async function render(request: Request, next: () => Promise<Response>) {
  const context = createContext({ request, defaultLocale: 'it' })
  const response = await onRequest(context, next)

  if (!response) {
    throw new Error('Missing middleware response')
  }

  return response
}

/** No extra sitemap headers are required by the portfolio. */
export const sitemapHeaders = {}
