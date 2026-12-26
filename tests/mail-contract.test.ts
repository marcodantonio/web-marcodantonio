import { expect, test, vi } from 'vitest'
import { submitMail } from '../worker/modules/mail-contract'

const letter = { to: 'recipient@example.test', subject: 'Test', text: 'Body' }

test('local capture never reports provider acceptance', async () => {
  const capture = vi.fn()
  await expect(submitMail(letter, { mode: 'local', capture })).resolves.toEqual({ status: 'simulated' })
  expect(capture).toHaveBeenCalledExactlyOnceWith(letter)
})

test.each(['cloudflare', 'resend'] as const)('requires the receipt issued by %s', async (mode) => {
  const receipt = mode === 'cloudflare' ? 'messageId' : 'id'
  const send = vi.fn().mockResolvedValue({ [receipt]: 'receipt' })
  await expect(submitMail(letter, { mode, send })).resolves.toEqual({ status: 'accepted', messageId: 'receipt' })
  expect(send).toHaveBeenCalledExactlyOnceWith(letter)

  const otherReceipt = mode === 'cloudflare' ? { id: 'foreign' } : { messageId: 'foreign' }

  for (const response of [null, true, otherReceipt, {}, { id: 1, messageId: 2 }, { [receipt]: '  ' }]) {
    send.mockResolvedValueOnce(response)
    await expect(submitMail(letter, { mode, send })).resolves.toEqual({ status: 'uncertain' })
  }

  send.mockRejectedValueOnce(new Error('offline'))
  await expect(submitMail(letter, { mode, send })).rejects.toThrow('offline')
})
