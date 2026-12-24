/** The parts of a focused element that decide which keys it answers to. */
export interface FocusedField {
  tagName: string
  type?: string
  isContentEditable?: boolean
}

/**
 * Whether a focused form field keeps `key` for itself, so the page's shortcuts must leave it alone:
 * text fields, lists, sliders and radio buttons use letters or arrows, while a checkbox only
 * answers to Space.
 */
export function fieldKeepsKey(field: FocusedField, key: string): boolean {
  if (field.isContentEditable) return true
  if (field.tagName === 'INPUT' && field.type === 'checkbox') return key === ' '
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(field.tagName)
}
