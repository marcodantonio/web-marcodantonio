import { expect, test, vi } from 'vitest'
import { applyHttpSecurity, requestIdHeader } from '../worker/lib/http-security'
import { withRequestId } from '../worker/lib/request-id'
import { logFailure } from '../worker/lib/safe-log'

test('the answer and the log lines of one request carry the same ID', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)

  const answer = () =>
    withRequestId(async () => {
      await Promise.resolve()
      logFailure('Example')
      const headers = new Headers()
      applyHttpSecurity(headers, { secure: true })

      return headers.get(requestIdHeader)
    })

  const ids = await Promise.all([answer(), answer()])
  const logged = log.mock.calls.map(([line]) => (JSON.parse(String(line)) as { requestId?: string }).requestId)
  expect(logged).toEqual(ids)
  expect(new Set(ids).size).toBe(2)
  logFailure('Job')
  expect(String(log.mock.lastCall?.[0])).not.toContain('requestId')
})
