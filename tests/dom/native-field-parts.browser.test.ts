import { expect, it } from 'vitest'
import { nativeField } from '../../src/components/ui/native-field'

it('keeps label activation and browser form values independent of field styling', ({ onTestFinished }) => {
  const form = document.body.appendChild(document.createElement('form'))
  onTestFinished(() => form.remove())
  const label = form.appendChild(document.createElement('label'))
  const field = form.appendChild(document.createElement('input'))
  const notes = form.appendChild(document.createElement('textarea'))
  const check = form.appendChild(document.createElement('input'))
  const range = form.appendChild(document.createElement('input'))
  field.name = 'title'
  field.required = true
  notes.name = 'notes'
  notes.defaultValue = 'Draft'
  check.id = 'native-field-choice'
  check.name = 'choice'
  label.htmlFor = check.id
  label.textContent = 'Include'
  range.name = 'level'
  range.defaultValue = '25'

  for (const [element, attributes] of [
    [label, nativeField.label],
    [field, nativeField.input],
    [notes, nativeField.textarea],
    [check, nativeField.checkbox],
    [range, nativeField.slider],
  ] as const) {
    for (const [key, value] of Object.entries(attributes)) {
      element.setAttribute(key, value)
    }
  }

  expect(label.matches('label[data-native-label][data-part="form-label"]')).toBe(true)
  expect(label.control).toBe(check)
  expect(field.matches('input[data-native-field][data-part="form-input"]')).toBe(true)
  expect(notes.matches('textarea[data-native-field][data-part="form-textarea"]')).toBe(true)
  expect(check.matches('input[type="checkbox"][data-native-checkbox][data-part="form-checkbox"]')).toBe(true)
  expect(range.matches('input[type="range"][data-native-slider][data-part="slider"]')).toBe(true)
  expect(form.checkValidity()).toBe(false)
  field.value = 'Title'
  label.click()
  range.stepUp()
  expect(form.checkValidity()).toBe(true)
  expect(Object.fromEntries(new FormData(form))).toEqual({ title: 'Title', notes: 'Draft', choice: 'on', level: '26' })
  form.reset()
  expect(check.checked).toBe(false)
  expect(range.valueAsNumber).toBe(25)
  expect(form.checkValidity()).toBe(false)
})
