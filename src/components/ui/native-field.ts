/** Shared markup for native controls. Owners provide names, values, labels and validation. */
export const nativeField = {
  label: { 'data-part': 'form-label', 'data-native-label': '' },
  input: { 'data-part': 'form-input', 'data-native-field': '' },
  textarea: { 'data-part': 'form-textarea', 'data-native-field': '' },
  checkbox: { type: 'checkbox', 'data-part': 'form-checkbox', 'data-native-checkbox': '' },
  slider: { type: 'range', 'data-part': 'slider', 'data-native-slider': '' },
} as const
