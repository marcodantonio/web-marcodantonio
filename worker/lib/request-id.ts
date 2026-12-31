import { AsyncLocalStorage } from 'node:async_hooks'

const current = new AsyncLocalStorage<string>()

/** The answer and each log line of one request carry the same ID. A value from the client is never used. */
export const withRequestId = <T>(run: () => T) => current.run(crypto.randomUUID(), run)

/** Undefined in a job, because no request started it. */
export const currentRequestId = () => current.getStore()
