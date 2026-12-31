import { logFailure } from './safe-log'

/** Cloudflare request lifetime, including optional cache and Worker exports. */
export type WorkerExecutionContext = {
  waitUntil(promise: Promise<unknown>): void
  passThroughOnException(): void
  props?: unknown
  exports?: unknown
  cache?: CacheContext
}

/** Register work exactly once. A failed registration must never replay a provider call. */
export function waitUntilIfAvailable(
  context: { readonly executionCtx: Pick<WorkerExecutionContext, 'waitUntil'> },
  task: Promise<unknown>
) {
  try {
    context.executionCtx.waitUntil(task)
  } catch {
    // The operation has already started. Observe its rejection without logging the payload.
    void task.catch(() => logFailure('background.task_failed'))
    logFailure('background.registration_failed')
  }
}
