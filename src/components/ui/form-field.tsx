import type { ComponentProps } from 'react'

type FieldProps = { id: string; label: string }
type InputProps = FieldProps & Omit<ComponentProps<'input'>, 'className' | 'style' | 'children'>
type TextareaProps = FieldProps & Omit<ComponentProps<'textarea'>, 'className' | 'style'>

/** Emit siblings so each native control keeps its visible label and the form's spacing. */
export function Input({ id, label, ...props }: InputProps) {
  return (
    <>
      <label data-part="form-label" htmlFor={id}>
        {label}
      </label>
      <input id={id} data-part="form-input" data-native-field="" {...props} />
    </>
  )
}

/** Keep rows, length limits and serialization on the textarea itself. */
export function Textarea({ id, label, ...props }: TextareaProps) {
  return (
    <>
      <label data-part="form-label" htmlFor={id}>
        {label}
      </label>
      <textarea id={id} data-part="form-textarea" data-native-field="" {...props} />
    </>
  )
}
