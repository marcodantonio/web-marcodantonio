import { expect, test } from 'vitest'
import { nativeButton } from '../src/components/ui/native-button'

test('only explicit submit and reset controls change a form', () => {
  expect(nativeButton({})).toEqual({
    type: 'button',
    'data-native-button': '',
    'data-loading': undefined,
    disabled: undefined,
    'aria-busy': undefined,
  })
  expect(nativeButton({ type: 'submit' }).type).toBe('submit')
  expect(nativeButton({ type: 'reset' }).type).toBe('reset')
})

test('pending state blocks activation without overwriting an independent busy or disabled state', () => {
  expect(nativeButton({ loading: true, disabled: false, 'aria-busy': false })).toMatchObject({
    disabled: true,
    'aria-busy': true,
    'data-loading': true,
  })
  expect(nativeButton({ loading: false, disabled: true, 'aria-busy': 'false' })).toMatchObject({
    disabled: true,
    'aria-busy': 'false',
    'data-loading': undefined,
  })
  expect(nativeButton({ disabled: false, 'aria-busy': true })).toMatchObject({
    disabled: false,
    'aria-busy': true,
  })
})

test('treats a present HTML disabled attribute as disabled, including its empty spelling', () => {
  expect(nativeButton({ type: null, disabled: '' })).toMatchObject({ type: 'button', disabled: true })
  expect(nativeButton({ disabled: null, 'aria-busy': null }).disabled).toBeUndefined()
})
