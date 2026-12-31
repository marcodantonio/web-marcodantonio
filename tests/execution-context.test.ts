import { describe, expect, it, vi } from 'vitest'
import { waitUntilIfAvailable } from '../worker/lib/execution-context'

describe('execution context helper', () => {
  it('uses executionCtx.waitUntil when available', () => {
    const waitUntil = vi.fn()
    const task = Promise.resolve()
    waitUntilIfAvailable({ executionCtx: { waitUntil } }, task)
    expect(waitUntil).toHaveBeenCalledWith(task)
  })

  it('handles missing execution context by attaching a catch handler', async () => {
    const task = Promise.reject(new Error('background-failure'))
    const badContext = {
      executionCtx: {
        waitUntil() {
          throw new Error('executionCtx missing')
        },
      },
    }

    waitUntilIfAvailable(badContext, task)
    await expect(task).rejects.toThrow('background-failure')
  })
})
