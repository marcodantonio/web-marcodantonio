/** Synthetic recipient for local delivery scenarios. */
export const recipient = 'reader@example.test'

/** Only a definite refusal permits resending the same delivery intent. */
export const refusal = {
  scenario: 'refused',
  sendOnce: async () => {
    throw new Error('E_RATE_LIMIT_EXCEEDED')
  },
}

/** Ambiguous provider outcomes must never trigger automatic replay. */
export const uncertainDeliveries = [
  {
    scenario: 'lost receipt',
    sendOnce: async () => {
      throw new TypeError('connection closed')
    },
  },
  { scenario: 'empty receipt', sendOnce: async () => ({ messageId: ' ' }) },
  { scenario: 'conflicting receipt', sendOnce: async () => ({ messageId: 'receipt', success: false }) },
]

/** All failure modes exercised at the delivery boundary. */
export const deliveryFailures = [refusal, ...uncertainDeliveries]
