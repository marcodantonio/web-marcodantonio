/** Local progress and recovery from storage failures in Explore. */
import { afterEach, expect, test, vi } from 'vitest'
import { load, save } from '../src/features/explore/lib/store.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

/** Isolate saved data and allow a single read or write to fail. */
function stubStorage() {
  const values = new Map<string, string>()
  const getItem = vi.fn((key: string) => values.get(key) ?? null)
  const setItem = vi.fn((key: string, value: string) => {
    values.set(key, value)
  })
  vi.stubGlobal('localStorage', { getItem, setItem })

  return { values, getItem, setItem }
}

test('Explore restores the saved missions and keeps player initials separate from other site data', () => {
  const { values } = stubStorage()
  values.set('name', 'another feature')
  const completed = ['agents', 'vision']
  save('missions', completed)
  save('name', 'MD1')
  completed.push('rooms')

  expect(load<string[]>('missions', [])).toEqual(['agents', 'vision'])
  expect(load('name', '')).toBe('MD1')
  expect(values.get('name')).toBe('another feature')
  expect(values.get('explore-name')).toBe('"MD1"')
})

test('a saved mute overrides the default sound setting', () => {
  stubStorage()
  expect(load('sound', true)).toBe(true)
  save('sound', false)
  expect(load('sound', true)).toBe(false)
})

test.each(['null', '["vision",'])('invalid mission data (%s) leaves initials intact and can be replaced', (raw) => {
  const { values } = stubStorage()
  values.set('explore-missions', raw)
  save('name', 'MD1')

  expect(load<string[]>('missions', [])).toEqual([])
  expect(load('name', '')).toBe('MD1')
  save('missions', ['network'])
  expect(load<string[]>('missions', [])).toEqual(['network'])
})

test('a blocked read uses the default without overwriting the saved preference', () => {
  const { getItem } = stubStorage()
  save('sound', false)
  getItem.mockImplementationOnce(() => {
    throw new DOMException('Storage blocked', 'SecurityError')
  })

  expect(load('sound', true)).toBe(true)
  expect(load('sound', true)).toBe(false)
})

test('a full store preserves the last completed missions and permits a later save', () => {
  const { setItem } = stubStorage()
  save('missions', ['agents'])
  setItem.mockImplementationOnce(() => {
    throw new DOMException('Storage full', 'QuotaExceededError')
  })

  const updated = ['agents', 'rooms']
  expect(() => save('missions', updated)).not.toThrow()
  expect(load<string[]>('missions', [])).toEqual(['agents'])
  save('missions', updated)
  expect(load<string[]>('missions', [])).toEqual(updated)
})
