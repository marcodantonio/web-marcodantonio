import { expect, test } from 'vitest'
import { edgeAddress } from '../worker/lib/edge-address'

test('only Cloudflare supplies the address used for throttling and audit', () => {
  const headers = new Headers({ 'x-real-ip': '192.0.2.1', 'x-forwarded-for': '192.0.2.2' })
  const read = (name: string) => headers.get(name)
  expect(edgeAddress(read)).toBeNull()
  headers.set('cf-connecting-ip', '2001:db8::1')
  expect(edgeAddress(read)).toBe('2001:db8::1')
  headers.append('cf-connecting-ip', '192.0.2.3')
  expect(edgeAddress(read)).toBeNull()
  expect(edgeAddress(() => '  ')).toBeNull()
})
