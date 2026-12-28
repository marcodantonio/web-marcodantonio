type Result<T> = { value: T } | { error: unknown }
type Flight<T> = {
  controller: AbortController
  readers: Set<(result: Result<T>) => void>
}

/** Share only concurrent reads within this owner. Keys must include every input that changes the result. */
export function sharedRead<K, T>(load: (key: K, signal: AbortSignal) => Promise<T>) {
  const active = new Map<K, Flight<T>>()

  async function start(key: K, flight: Flight<T>) {
    let result: Result<T>

    try {
      result = { value: await load(key, flight.controller.signal) }
    } catch (error) {
      result = { error }
    }

    // An uncancellable import or decode may finish after a replacement has started.
    if (active.get(key) !== flight) {
      return
    }

    active.delete(key)

    for (const finish of flight.readers) {
      finish(result)
    }

    flight.readers.clear()
  }

  return (key: K, signal?: AbortSignal) =>
    new Promise<T>((resolve, reject) => {
      signal?.throwIfAborted()
      const current = active.get(key)
      const flight: Flight<T> = current ?? { controller: new AbortController(), readers: new Set() }

      function finish(result: Result<T>) {
        signal?.removeEventListener('abort', leave)

        if ('error' in result) {
          reject(result.error)
        } else {
          resolve(result.value)
        }
      }

      function leave() {
        flight.readers.delete(finish)
        reject(signal?.reason)

        if (!flight.readers.size) {
          active.delete(key)
          flight.controller.abort(signal?.reason)
        }
      }

      flight.readers.add(finish)
      signal?.addEventListener('abort', leave, { once: true })

      if (!current) {
        active.set(key, flight)
        void start(key, flight)
      }
    })
}
