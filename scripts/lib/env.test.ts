import { describe, expect, it } from 'vitest'
import { envValue } from './env.ts'

describe('envValue', () => {
  const file = 'LICHESS_TOKEN=abc\nGEMINI_API_KEY="key-1"\nGEMINI_API_KEY_ELIAS_VOICE=key-2\r\nEMPTY=\n'

  it('reads the named line only, not one whose name merely starts the same way', () => {
    expect(envValue(file, 'GEMINI_API_KEY')).toBe('key-1')
    expect(envValue(file, 'GEMINI_API_KEY_ELIAS_VOICE')).toBe('key-2')
  })

  it('treats a missing or blank value as unset', () => {
    expect(envValue(file, 'EMPTY')).toBeUndefined()
    expect(envValue(file, 'NOPE')).toBeUndefined()
  })
})
