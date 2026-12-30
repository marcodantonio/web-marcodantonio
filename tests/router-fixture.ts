import { NativeRouter } from '../worker/lib/native-router.ts'

/** Exercise the production registration path with a synthetic resource. */
export function routerFixture(handler: (request: Request) => Response) {
  const dispatch = new NativeRouter<object>().get('/api/items', handler).post('/api/items', handler).handler()
  return (path: string, method: string) => dispatch(new Request('https://router.test' + path, { method }), {})
}
