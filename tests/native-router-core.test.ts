import { expect, test } from 'vitest'
import { dispatchRoutes } from '../worker/lib/native-router-core.ts'

test('handlers unwind in registration order and can replace a downstream response', async () => {
  const calls: string[] = []
  const result = await dispatchRoutes<string, Response>(
    ['outer', 'inner'],
    async (name, next) => {
      calls.push(name)
      const response = await next()
      calls.push(name)

      return name === 'outer' ? new Response(await response.text(), { status: 201 }) : response
    },
    () => new Response('body')
  )

  expect(calls).toEqual(['outer', 'inner', 'inner', 'outer'])
  expect(result.status).toBe(201)
  expect(await result.text()).toBe('body')
})

test('a short circuit skips the remaining handlers and the terminal action', async () => {
  const calls: string[] = []
  const result = await dispatchRoutes<string, Response>(
    ['quota', 'endpoint'],
    (name) => {
      calls.push(name)

      return new Response(null, { status: 429 })
    },
    () => {
      throw new Error('unexpected fallback')
    }
  )

  expect(result.status).toBe(429)
  expect(calls).toEqual(['quota'])
})

test('the continuation is single-use even while the first call is pending', async () => {
  let calls = 0
  await dispatchRoutes(
    ['guard'],
    async (_, next) => {
      const first = next()
      await expect(next()).rejects.toThrow('next() called multiple times')
      await first
    },
    () => {
      calls++
    }
  )

  expect(calls).toBe(1)
})

test('errors propagate unchanged unless the router handles them inside the chain', async () => {
  const failure = new Error('missing')
  const missing = () => {
    throw failure
  }

  await expect(dispatchRoutes<string, void>([], (_, next) => next(), missing)).rejects.toBe(failure)
  const events: string[] = []
  await dispatchRoutes<string, void>(
    ['outer'],
    async (name, next) => {
      await next()
      events.push(name)
    },
    missing,
    (error, route) => {
      expect(error).toBe(failure)
      expect(route).toBeUndefined()
      events.push('handled')
    }
  )

  expect(events).toEqual(['handled', 'outer'])
})

test('an empty selection delegates to the site while a failed endpoint retains its identity', async () => {
  const failure = new Error('failed')
  const endpoint = () => {
    throw failure
  }

  const dispatch = (routes: Array<() => Response>) =>
    dispatchRoutes<() => Response, Response | null>(
      routes,
      (handler) => handler(),
      () => null,
      (error, route) => {
        expect(error).toBe(failure)
        expect(route).toBe(endpoint)

        return new Response(null, { status: 500 })
      }
    )

  expect(await dispatch([])).toBeNull()
  expect((await dispatch([endpoint]))?.status).toBe(500)
})
