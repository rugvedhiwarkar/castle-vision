import { describe, expect, it } from 'vitest'
import { checkWords, normaliseWords } from './wordCheck.ts'

describe('normalising words', () => {
  it('reads squares, digits, case and contractions the same way', () => {
    expect(normaliseWords('Pawn to e5!')).toEqual(['pawn', 'to', 'e', 'five'])
    expect(normaliseWords('pawn to E-5')).toEqual(['pawn', 'to', 'e', 'five'])
    expect(normaliseWords('pawn to e five')).toEqual(['pawn', 'to', 'e', 'five'])
    expect(normaliseWords('It’s my move. Don’t panic.')).toEqual([
      'it',
      'is',
      'my',
      'move',
      'do',
      'not',
      'panic',
    ])
    expect(normaliseWords('the center')).toEqual(['the', 'centre'])
  })
})

describe('checking a recording against its script', () => {
  const script = 'Knight to f3. It develops, and it aims at the centre: it attacks my pawn on e5.'

  it('accepts a faithful transcript, whatever its punctuation', () => {
    expect(
      checkWords(script, 'knight to F3 it develops and it aims at the centre it attacks my pawn on e5'),
    ).toEqual({
      ok: true,
      errorRate: 0,
      longestGap: 0,
      edgeExtras: 0,
    })
  })

  it('accepts a word or two misheard', () => {
    const check = checkWords(
      script,
      'Night to f3. It develops, and it aims at the centre: it attacks my pawn on e5.',
    )
    expect(check.ok).toBe(true)
    expect(check.errorRate).toBeGreaterThan(0)
  })

  it('rejects a skipped phrase', () => {
    const check = checkWords(script, 'Knight to f3. It develops. It attacks my pawn on e5.')
    expect(check.ok).toBe(false)
    expect(check.longestGap).toBeGreaterThanOrEqual(3)
  })

  it('rejects the next bubble’s words cut into this clip', () => {
    expect(checkWords(script, `${script} Pawn to d4, the centre.`).ok).toBe(false)
  })

  it('rejects even one neighbouring word left at either end of the clip', () => {
    expect(checkWords(script, `Good. ${script}`)).toMatchObject({ ok: false, edgeExtras: 1 })
    expect(checkWords(script, `${script} Pawn`)).toMatchObject({ ok: false, edgeExtras: 1 })
    // A word heard in the middle is a mishearing, not a leak.
    expect(checkWords(script, script.replace('develops,', 'develops, well,')).ok).toBe(true)
  })

  it('rejects silence', () => {
    expect(checkWords(script, '').ok).toBe(false)
  })
})
