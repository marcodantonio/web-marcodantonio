import { createRouter } from '../worker/lib/native-router.ts'

/** Register the same two verbs through the site's public router API. */
export function routerFixture(handler: (request: Request) => Response) {
  const dispatch = createRouter({ '/api/items': { GET: handler, POST: handler } })

  return (path: string, method: string) => dispatch(new Request('https://router.test' + path, { method }), {})
}
