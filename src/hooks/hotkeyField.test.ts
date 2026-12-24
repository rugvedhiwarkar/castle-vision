import { describe, expect, it } from 'vitest'
import { fieldKeepsKey } from './hotkeyField'

describe('fieldKeepsKey', () => {
  it('leaves a checkbox only Space', () => {
    const checkbox = { tagName: 'INPUT', type: 'checkbox' }
    expect(fieldKeepsKey(checkbox, ' ')).toBe(true)
    expect(fieldKeepsKey(checkbox, 'ArrowRight')).toBe(false)
    expect(fieldKeepsKey(checkbox, 'f')).toBe(false)
  })

  it.each([
    { tagName: 'INPUT', type: 'text' },
    { tagName: 'INPUT', type: 'radio' },
    { tagName: 'INPUT', type: 'range' },
    { tagName: 'TEXTAREA' },
    { tagName: 'SELECT' },
    { tagName: 'DIV', isContentEditable: true },
  ])('leaves every key to %o', (field) => {
    expect(fieldKeepsKey(field, 'ArrowRight')).toBe(true)
    expect(fieldKeepsKey(field, 'f')).toBe(true)
  })

  it('keeps nothing for a button or the page', () => {
    expect(fieldKeepsKey({ tagName: 'BUTTON', type: 'button' }, 'ArrowRight')).toBe(false)
    expect(fieldKeepsKey({ tagName: 'BODY' }, 'f')).toBe(false)
  })
})
