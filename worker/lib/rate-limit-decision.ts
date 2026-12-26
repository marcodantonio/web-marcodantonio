type Counter = { attempt: number; limit: number }
type Binding = { limit(options: { key: string }): Promise<{ success: boolean }> }

/** The attempt number includes the current request, even before a counter is persisted. */
export const rateLimitAllows = ({ attempt, limit }: Counter) => attempt <= limit

/** Consume the native quota once and propagate binding errors to the caller. */
export const consumeBinding = async (binding: Binding, key: string) => (await binding.limit({ key })).success
