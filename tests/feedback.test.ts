import { expect, test } from 'vitest'
import { feedback } from '../src/lib/feedback'

test.each([
  ['success', 'status'],
  ['info', 'status'],
  ['error', 'alert'],
] as const)('preserves localized %s feedback and its live region role', (kind, role) => {
  const message = '\u00c8 pronto <a> & \u5b8c\u4e86'
  expect(feedback(kind, message)).toEqual({ kind, message, role })
})

test('only blank feedback clears the message', () => {
  expect(feedback('info', '  \n').message).toBe('')
  expect(feedback('success', '  Ready  ').message).toBe('  Ready  ')
})
