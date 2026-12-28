import { expect, test, vi } from 'vitest'
import { exclusiveAction } from '../src/lib/resources/exclusive-action'

test('starts immediately, ignores reentry and drops duplicates only within the same action', async () => {
  const run = exclusiveAction()
  const other = exclusiveAction()
  const duplicate = vi.fn(async () => {})
  const events: string[] = []
  const first = run(async () => {
    events.push('started')
    await run(duplicate)
    events.push('finished')
  })

  expect(events).toEqual(['started'])
  await Promise.all([run(duplicate), other(async () => void events.push('other')), first])
  expect(events).toEqual(['started', 'other', 'finished'])
  expect(duplicate).not.toHaveBeenCalled()
  await run(duplicate)
  expect(duplicate).toHaveBeenCalledOnce()
})

test('propagates failure and releases the action for a deliberate retry', async () => {
  const run = exclusiveAction()
  const failure = new Error('offline')

  await expect(run(() => Promise.reject(failure))).rejects.toBe(failure)
  await expect(
    run(() => {
      throw failure
    })
  ).rejects.toBe(failure)
  const retry = vi.fn(async () => {})
  await run(retry)
  expect(retry).toHaveBeenCalledOnce()
})
