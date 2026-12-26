type MailTransport<Message> =
  | { mode: 'local'; capture: (message: Message) => unknown }
  | { mode: 'cloudflare' | 'resend'; send: (message: Message) => Promise<unknown> }

/** Only a provider receipt proves acceptance. Keep transport errors available to the caller's retry policy. */
export async function submitMail<Message extends { subject: string }>(
  message: Message,
  transport: MailTransport<Message>
) {
  if (transport.mode === 'local') {
    await transport.capture(message)

    return { status: 'simulated' } as const
  }

  const response = await transport.send(message)
  const field = transport.mode === 'cloudflare' ? 'messageId' : 'id'
  const messageId: unknown = response && typeof response === 'object' ? Reflect.get(response, field) : undefined

  if (typeof messageId !== 'string' || !messageId.trim()) {
    return { status: 'uncertain' } as const
  }

  return { status: 'accepted', messageId } as const
}

/** One mailbox per local preview or test. Never retain recipient data in a global store. */
export function createLocalMailbox<Message extends { subject: string }>() {
  const messages: Message[] = []

  return {
    mode: 'local' as const,
    messages,
    capture(message: Message) {
      messages.push(structuredClone(message))
    },
  }
}
