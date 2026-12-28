import { expect, it } from 'vitest'
import { pendingButtons } from '../../src/components/ui/native-button'

it('blocks all triggers and restores each original state without replacing labels or form actions', () => {
  const submit = document.createElement('button')
  submit.type = 'submit'
  submit.textContent = 'Save'
  const locked = document.createElement('button')
  locked.disabled = true
  locked.setAttribute('aria-busy', 'false')
  locked.setAttribute('data-loading', '')
  const restore = pendingButtons([submit, locked])

  for (const button of [submit, locked]) {
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.getAttribute('data-loading')).toBe('true')
  }

  expect(submit.type).toBe('submit')
  expect(submit.textContent).toBe('Save')
  restore()
  expect(submit.disabled).toBe(false)
  expect(submit.hasAttribute('aria-busy')).toBe(false)
  expect(submit.hasAttribute('data-loading')).toBe(false)
  expect(locked.disabled).toBe(true)
  expect(locked.getAttribute('aria-busy')).toBe('false')
  expect(locked.getAttribute('data-loading')).toBe('')
})
