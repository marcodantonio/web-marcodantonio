import { NativeRouter } from '../worker/lib/native-router'

/** Register the same two verbs through the site's public router API. */
export function routerFixture(handler: (request: Request) => Response) {
  const app = new NativeRouter()
  app.get('/api/items', (context) => handler(context.req.raw))
  app.post('/api/items', (context) => handler(context.req.raw))

  return (path: string, method: string) => app.request(path, { method })
}
