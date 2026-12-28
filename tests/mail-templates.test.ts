import { expect, test, vi } from 'vitest'
import { createLocalMailbox, submitMail } from '../worker/modules/mail-contract'
import { accessMail, contactMail, mailParagraphs } from '../worker/modules/mail-templates'

test('captures a localized access letter without contacting a provider', async () => {
  const capture = vi.fn()
  const letter = accessMail({ subject: 'Accesso', instruction: 'Codice 001234', expiry: 'Vale 10 minuti.' })

  await expect(submitMail(letter, { mode: 'local', capture })).resolves.toEqual({ status: 'simulated' })
  expect(capture).toHaveBeenCalledExactlyOnceWith({ subject: 'Accesso', text: 'Codice 001234\n\nVale 10 minuti.' })
})

test('keeps the introduction, optional link and final warning in reading order', () => {
  const letter = accessMail({
    subject: 'Login',
    intro: 'Welcome',
    instruction: 'Code: 012345',
    expiry: '10 minutes',
    link: 'Open: https://example.test/?a=1&b=2',
    notice: 'Do not share.',
  })

  expect(letter.text).toBe(
    'Welcome\n\nCode: 012345\n\n10 minutes\n\nOpen: https://example.test/?a=1&b=2\n\nDo not share.'
  )
})

test('preserves contact text and escapes sender and message once for HTML', () => {
  const letter = contactMail("o'brien@example.test", '<b>"Hi"</b> & you\r\nNext\rLast\nEnd')

  expect(letter.subject).toBe("New message from o'brien@example.test")
  expect(letter.text).toBe('From: o\'brien@example.test\n\n<b>"Hi"</b> & you\r\nNext\rLast\nEnd')
  expect(letter.html).toBe(
    '<p><strong>From:</strong> o&#039;brien@example.test</p><hr /><p>&lt;b&gt;&quot;Hi&quot;&lt;/b&gt; &amp; you<br>Next<br>Last<br>End</p>'
  )
})

test('propagates failed local writes without reporting a simulated delivery', async () => {
  const capture = vi.fn().mockRejectedValue(new Error('mailbox full'))

  await expect(submitMail(contactMail('a@example.test', 'Hi'), { mode: 'local', capture })).rejects.toThrow(
    'mailbox full'
  )
  expect(capture).toHaveBeenCalledTimes(1)
})

test('keeps local previews isolated and snapshots each message at delivery', async () => {
  const first = createLocalMailbox<ReturnType<typeof contactMail>>()
  const second = createLocalMailbox<ReturnType<typeof contactMail>>()
  const letter = contactMail('a@example.test', 'First')

  await submitMail(letter, first)
  letter.text = 'Second'
  await submitMail(letter, first)
  expect(first.messages.map(({ text }) => text)).toEqual(['From: a@example.test\n\nFirst', 'Second'])
  expect(second.messages).toEqual([])
})

test('optional paragraphs leave no gaps or changes to codes, links and multiline instructions', () => {
  const link = 'https://example.test/confirm?a=1&b=2'
  expect(mailParagraphs(undefined, 'Code: 001234', '', link, 'Expires soon.\nUse once.')).toBe(
    'Code: 001234\n\n' + link + '\n\nExpires soon.\nUse once.'
  )
  expect(accessMail({ subject: 'Reset', intro: 'Open', instruction: '', expiry: 'Today', link })).toEqual({
    subject: 'Reset',
    text: 'Open\n\nToday\n\n' + link,
  })
})
