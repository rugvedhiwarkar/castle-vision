import { describe, expect, it } from 'vitest'
import { parseUci, sameMove, toUci } from './uci'

describe('parseUci', () => {
  it('parses plain and promotion moves', () => {
    expect(parseUci('e2e4')).toEqual({ from: 'e2', to: 'e4' })
    expect(parseUci('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' })
  })

  it.each(['', 'e2', 'e2e9', 'e7e8k', 'e2e4qq', 'z1a1'])('rejects %j', (uci) => {
    expect(() => parseUci(uci)).toThrow(SyntaxError)
  })

  it('round-trips through toUci', () => {
    for (const uci of ['a1h8', 'b7b8n']) expect(toUci(parseUci(uci))).toBe(uci)
  })
})

describe('sameMove', () => {
  it('compares squares and promotion', () => {
    expect(sameMove(parseUci('e7e8q'), parseUci('e7e8q'))).toBe(true)
    expect(sameMove(parseUci('e7e8q'), parseUci('e7e8n'))).toBe(false)
    expect(sameMove(parseUci('e2e4'), { from: 'e2', to: 'e4', promotion: undefined })).toBe(true)
  })
})
