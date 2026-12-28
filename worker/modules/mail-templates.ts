/** Rendered content has no provider, recipient or retry metadata. */
export type MailContent = { subject: string; text: string; html?: string }

/** Separate optional sections without altering whitespace inside a translated paragraph. */
export function mailParagraphs(...sections: (string | undefined)[]) {
  return sections.filter(Boolean).join('\n\n')
}

/** Keep localized access instructions, expiry and recovery options in reading order. */
export function accessMail(copy: {
  subject: string
  intro?: string
  instruction: string
  expiry: string
  link?: string
  notice?: string
}): Pick<MailContent, 'subject' | 'text'> {
  return {
    subject: copy.subject,
    text: mailParagraphs(copy.intro, copy.instruction, copy.expiry, copy.link, copy.notice),
  }
}

function escapeContact(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

/** Render a contact notification from a validated sender address and plain message. */
export function contactMail(sender: string, message: string): Required<MailContent> {
  const body = escapeContact(message).replaceAll(/\r\n?|\n/g, '<br>')

  return {
    subject: `New message from ${sender}`,
    text: `From: ${sender}\n\n${message}`,
    html: `<p><strong>From:</strong> ${escapeContact(sender)}</p><hr /><p>${body}</p>`,
  }
}
