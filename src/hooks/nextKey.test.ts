import { describe, expect, it } from 'vitest'
import { focusKind, isNextKey } from './nextKey'

describe('isNextKey', () => {
  it('takes Enter, Space and → as Next when nothing in particular has focus', () => {
    expect(isNextKey('Enter', 'page')).toBe(true)
    expect(isNextKey(' ', 'page')).toBe(true)
    expect(isNextKey('ArrowRight', 'page')).toBe(true)
  })

  it('leaves Enter and Space to a focused button, which clicks on them itself', () => {
    expect(isNextKey('Enter', 'control')).toBe(false)
    expect(isNextKey(' ', 'control')).toBe(false)
    expect(isNextKey('ArrowRight', 'control')).toBe(true)
  })

  it('leaves every key to a widget that moves on the arrows', () => {
    expect(isNextKey('ArrowRight', 'arrows')).toBe(false)
    expect(isNextKey('Enter', 'arrows')).toBe(false)
  })

  it('ignores other keys', () => {
    expect(isNextKey('ArrowLeft', 'page')).toBe(false)
    expect(isNextKey('n', 'page')).toBe(false)
  })
})

describe('focusKind', () => {
  it('treats anything that is not an element as the page', () => {
    expect(focusKind(null)).toBe('page')
  })
})
