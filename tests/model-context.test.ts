import { getEventListeners } from 'node:events'
import { useEffect } from 'react'
import { afterEach, assert, expect, test, vi } from 'vitest'
import WebMCPTools from '../src/components/webmcp-tools.tsx'
import { agentCatalog } from '../src/lib/agent-discovery.ts'
import { explorePath, homePath } from '../src/lib/locale.ts'
import type { ModelContextTool } from '../src/lib/model-context.ts'
import type { Lang } from '../src/i18n/index.ts'
import { siteProfile } from '../src/site.ts'

const view = vi.hoisted(() => ({ lang: 'it', path: '/' }))
vi.mock('react', () => ({ useEffect: vi.fn() }))
vi.mock('@/contexts/language-context', () => ({ useLanguage: () => view }))
vi.mock('@/contexts/navigation-context', () => ({ useNavigation: () => view }))

function browser() {
  const tab = Object.assign(new EventTarget(), { open: vi.fn() })
  const registerTool = vi.fn<(tool: ModelContextTool, options: { signal: AbortSignal }) => void>()
  const context = { registerTool }
  const fallback = vi.fn()
  vi.stubGlobal('window', tab)
  vi.stubGlobal('document', { modelContext: context })
  vi.stubGlobal('navigator', { modelContext: { registerTool: fallback } })

  return { tab, registerTool, context, fallback }
}

function mount(lang: Lang, path: string = homePath(lang)) {
  view.lang = lang
  view.path = path
  const effect = vi.mocked(useEffect)
  effect.mockClear()
  WebMCPTools()
  const [setup, dependencies] = effect.mock.calls[0]

  return { stop: setup(), dependencies }
}

afterEach(() => {
  window.dispatchEvent(new Event('pagehide'))
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

test('the document owns exactly the advertised tools until the home page is left', () => {
  const { tab, context, fallback, registerTool } = browser()
  const home = mount('it')
  const duplicate = mount('it')
  duplicate.stop?.()
  expect(registerTool.mock.calls.map(([tool]) => tool.name)).toEqual(agentCatalog.webmcp.map(({ name }) => name))
  expect(registerTool.mock.contexts.every((receiver) => receiver === context)).toBe(true)
  expect(fallback).not.toHaveBeenCalled()
  const signal = registerTool.mock.calls[0][1].signal
  expect(registerTool.mock.calls.every(([, options]) => options.signal === signal)).toBe(true)
  tab.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }))
  expect(signal.aborted).toBe(false)
  home.stop?.()
  expect(signal.aborted).toBe(true)
  expect(getEventListeners(tab, 'pagehide')).toHaveLength(0)

  const map = mount('it', explorePath('it'))
  expect(map.dependencies).not.toEqual(home.dependencies)
  expect(registerTool).toHaveBeenCalledTimes(4)
  const back = mount('it')
  expect(registerTool).toHaveBeenCalledTimes(8)
  back.stop?.()
})

test('a language change renews only this registration and keeps the CV override', async () => {
  const { registerTool, tab } = browser()
  const first = mount('it')
  const download = (input: Record<string, unknown> = {}) => {
    const call = registerTool.mock.calls.findLast(([tool]) => tool.name === 'download_cv')
    assert.isDefined(call)

    return call[0].execute(input)
  }

  await download()
  expect(tab.open).toHaveBeenLastCalledWith('/cv/it', '_blank', 'noopener,noreferrer')
  first.stop?.()
  const second = mount('en')
  first.stop?.()
  expect(registerTool).toHaveBeenCalledTimes(8)
  const signal = registerTool.mock.calls[4][1].signal
  expect(signal.aborted).toBe(false)
  await download()
  expect(tab.open).toHaveBeenLastCalledWith('/cv/en', '_blank', 'noopener,noreferrer')
  await download({ lang: 'it' })
  expect(tab.open).toHaveBeenLastCalledWith('/cv/it', '_blank', 'noopener,noreferrer')
  tab.dispatchEvent(new Event('pagehide'))
  expect(signal.aborted).toBe(true)
  second.stop?.()
})

test('home actions keep reduced motion, field focus and the public email', async () => {
  const { tab, context, registerTool } = browser()
  const section = { scrollIntoView: vi.fn() }
  const input = { focus: vi.fn() }
  const writeText = vi.fn()
  const getElementById = vi.fn(() => section)
  const querySelector = vi.fn(() => input)
  const scrollTo = vi.fn()
  Object.assign(tab, { matchMedia: () => ({ matches: true }), scrollTo })
  vi.stubGlobal('document', { modelContext: context, getElementById, querySelector })
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const home = mount('en')
  const [scroll, focus, , copy] = registerTool.mock.calls.map(([tool]) => tool)
  await scroll.execute({ section: 'top' })
  expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: 'instant' })
  await scroll.execute({ section: 'projects' })
  expect(getElementById).toHaveBeenCalledWith('projects')
  expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior: 'instant', block: 'start' })
  await focus.execute({})
  expect(getElementById).toHaveBeenLastCalledWith('contact')
  expect(querySelector).toHaveBeenCalledWith('input[name="senderEmail"]')
  expect(input.focus).toHaveBeenCalledOnce()
  await copy.execute({})
  expect(writeText).toHaveBeenCalledExactlyOnceWith(siteProfile.email)
  home.stop?.()
})

test('an incomplete document API falls back to navigator and a missing API is harmless', () => {
  const { fallback } = browser()
  vi.stubGlobal('document', { modelContext: { registerTool: true } })
  const home = mount('it')
  expect(fallback).toHaveBeenCalledTimes(4)
  home.stop?.()
  vi.stubGlobal('navigator', {})
  expect(() => mount('it')).not.toThrow()
})

test('a rejected tool releases the partial batch without switching to another owner', () => {
  const { tab, registerTool, fallback } = browser()
  registerTool
    .mockImplementationOnce(() => undefined)
    .mockImplementationOnce(() => {
      throw new Error('Already registered')
    })

  mount('en')
  expect(registerTool.mock.calls[0][1].signal.aborted).toBe(true)
  expect(getEventListeners(tab, 'pagehide')).toHaveLength(0)
  expect(fallback).not.toHaveBeenCalled()
})
