import { expect, test } from 'vitest'
import { maxVisitEvents, visitEventsForSend } from '../src/lib/visit-data'
import { readBatch } from '../src/lib/visit-batch'
import { validateString } from '../worker/lib/validate'

test('checks contact and question limits after trimming without coercing form fields', () => {
  const question = 'é'.repeat(500)
  expect(validateString('  ' + question + '  ', 500)).toBe(true)
  expect(validateString(question + 'a', 500)).toBe(false)
  expect(validateString(' \n', 5000)).toBe(false)
  expect(validateString(null, 5000)).toBe(false)
  expect(validateString(new Blob(['text']), 5000)).toBe(false)
})

test('keeps a full browser batch valid on the Worker without adding a navigation click', () => {
  const page = '/'
  const open = { kind: 'open', name: page } as const
  const interaction = { kind: 'click', name: page, place: page } as const
  const queue = [open, ...Array.from({ length: maxVisitEvents - 1 }, () => interaction)]
  const events = visitEventsForSend(queue, page, '/pricing')
  expect(events).toEqual(queue)
  expect(visitEventsForSend([...queue, interaction], page)).toBeUndefined()
  const body = { page, lang: 'it', theme: 'light', source: '', events }
  expect(readBatch(JSON.stringify(body))?.events).toHaveLength(maxVisitEvents)
  const click = { kind: 'click', name: page, place: 'a'.repeat(81) }
  expect(readBatch(JSON.stringify({ ...body, events: [open, click] }))).toBeNull()
  expect(readBatch(JSON.stringify({ ...body, theme: undefined }))?.theme).toBe('light')
})

test('drops an invalid batch before sending and keeps optional wire fields absent', () => {
  const open = { kind: 'open', name: '/' } as const
  expect(visitEventsForSend([open], open.name)).toStrictEqual([open])
  expect(visitEventsForSend([], open.name)).toBeUndefined()
  expect(visitEventsForSend([open, { ...open, name: '' }], open.name)).toBeUndefined()
  const view = { kind: 'view', name: open.name, seconds: Infinity } as const
  expect(visitEventsForSend([open, view], open.name)).toBeUndefined()
})
