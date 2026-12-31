import { expect, onTestFinished, test, vi } from 'vitest'
import { getTranslations } from '@/i18n'
import { askPersonAI } from '../worker/modules/personai'

// Simulate a project published before its list of tools is ready.
vi.mock('@/site', async (importOriginal) => {
  const site = await importOriginal<typeof import('@/site')>()

  return { ...site, projectTags: site.projectTags.slice(0, -1) }
})

test('a project without stack tags still contributes its description and outcome to the chat', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValueOnce(Response.json({ success: true, hostname: 'marcodantonio.it', action: 'personai' }))
  )
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  const run = vi.fn().mockResolvedValue({ response: { answer: 'OK' } })
  const bindings = { TURNSTILE_SECRET_KEY: 'test-challenge' } as Env
  Object.assign(bindings, { AI: { run } })
  const request = new Request('https://marcodantonio.it/api/personai', {
    method: 'POST',
    headers: { origin: 'https://marcodantonio.it' },
    body: JSON.stringify({ question: 'Recent projects?', lang: 'en', turnstileToken: 'proof' }),
  })

  const response = await askPersonAI(request, bindings)
  expect(response.status).toBe(200)
  expect(run).toHaveBeenCalledOnce()
  const project = getTranslations('en').projects.items.at(-1)!
  const prompt: string = run.mock.calls[0][1].messages[0].content
  expect(prompt.includes(project.description)).toBe(true)
  expect(prompt.includes(project.output)).toBe(true)
  expect(prompt.includes('Stack: undefined')).toBe(false)
})
