import type { ComponentProps } from 'react'
import { nativeField } from './native-field'

type FieldProps = { id: string; label: string }
type InputProps = FieldProps & Omit<ComponentProps<'input'>, 'className' | 'style' | 'children'>
type TextareaProps = FieldProps & Omit<ComponentProps<'textarea'>, 'className' | 'style'>

/** Emit siblings so each native control keeps its visible label and the form's spacing. */
export function Input({ id, label, ...props }: InputProps) {
  return (
    <>
      <label {...nativeField.label} htmlFor={id}>
        {label}
      </label>
      <input id={id} {...nativeField.input} {...props} />
    </>
  )
}

/** Keep rows, length limits and serialization on the textarea itself. */
export function Textarea({ id, label, ...props }: TextareaProps) {
  return (
    <>
      <label {...nativeField.label} htmlFor={id}>
        {label}
      </label>
      <textarea id={id} {...nativeField.textarea} {...props} />
    </>
  )
}
