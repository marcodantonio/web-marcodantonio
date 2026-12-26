const transient = new Set([502, 503, 504])

/** Each attempt has its own deadline. Caller cancellation applies to both. */
export async function requestWithTimeout(
  init: RequestInit,
  send: (signal: AbortSignal) => Promise<Response>
): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase()
  let retry = method === 'GET' || method === 'HEAD'

  for (;;) {
    init.signal?.throwIfAborted()
    const deadline = AbortSignal.timeout(10_000)
    const signal = init.signal ? AbortSignal.any([init.signal, deadline]) : deadline
    let response: Response

    try {
      response = await send(signal)
    } catch (error) {
      init.signal?.throwIfAborted()

      if (!retry || !(deadline.aborted || error instanceof TypeError)) {
        throw error
      }

      retry = false
      continue
    }

    if (!retry || !transient.has(response.status) || response.headers.has('Retry-After')) {
      return response
    }

    retry = false
    await response.body?.cancel()
  }
}
