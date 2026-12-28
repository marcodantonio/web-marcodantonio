type Result<T> = T | Promise<T>

/** Run the selected handlers in order. Each frame owns its continuation and error boundary. */
export async function dispatchRoutes<Route, Output>(
  routes: readonly Route[],
  invoke: (route: Route, next: () => Promise<Output>) => Result<Output>,
  finish: () => Result<Output>,
  onError?: (error: unknown, route: Route | undefined) => Result<Output>
): Promise<Output> {
  async function run(index: number): Promise<Output> {
    const route = routes[index]

    try {
      if (route === undefined) {
        return await finish()
      }

      let called = false

      return await invoke(route, async () => {
        if (called) {
          throw new Error('next() called multiple times')
        }

        called = true

        return run(index + 1)
      })
    } catch (error) {
      if (!onError) {
        throw error
      }

      return onError(error, route)
    }
  }

  return run(0)
}
