import { describe, expect, it } from 'vitest'
import { tagThemes } from './themes'

const crushing = { kind: 'cp', value: 900 } as const

describe('tagThemes', () => {
  it('tags a knight fork of king and queen', () => {
    // 1... Nc2+ forks the king on e1 and the rook on a1.
    const fen = 'r3k3/8/8/8/3n4/8/8/R3K3 b - - 0 30'
    const themes = tagThemes({
      fen,
      player: 'black',
      solution: ['d4c2', 'e1d2', 'c2a1'],
      finalScore: { kind: 'cp', value: -900 },
      kind: 'missed-win',
    })
    expect(themes).toEqual(expect.arrayContaining(['fork', 'short', 'endgame', 'crushing']))
  })

  it('tags a capture of an unguarded piece', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/3Q4/8/PPPPPPPP/RNB1KBNR b KQkq - 0 2'
    const themes = tagThemes({
      fen,
      player: 'black',
      solution: ['e5d4'],
      finalScore: { kind: 'cp', value: -800 },
      kind: 'missed-win',
    })
    expect(themes).toEqual(expect.arrayContaining(['hangingPiece', 'oneMove', 'opening', 'crushing']))
  })

  it('tags a back-rank mate with its length', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 25'
    const themes = tagThemes({
      fen,
      player: 'white',
      solution: ['d1d8'],
      finalScore: crushing,
      kind: 'missed-win',
    })
    expect(themes).toEqual(expect.arrayContaining(['mate', 'mateIn1', 'backRankMate', 'oneMove']))
    expect(themes).not.toContain('crushing')
  })

  it('marks a saving move as defensive', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 25'
    const themes = tagThemes({
      fen,
      player: 'black',
      solution: ['h7h6'],
      finalScore: { kind: 'cp', value: 40 },
      kind: 'mistake',
    })
    expect(themes).toEqual(expect.arrayContaining(['equality', 'defensiveMove']))
  })

  it('tags promotions and long lines', () => {
    const fen = '8/P5k1/8/8/8/8/6K1/8 w - - 0 50'
    const themes = tagThemes({
      fen,
      player: 'white',
      solution: ['a7a8q', 'g7f7', 'g2f3', 'f7e7', 'f3e4'],
      finalScore: crushing,
      kind: 'missed-win',
    })
    expect(themes).toEqual(expect.arrayContaining(['promotion', 'long', 'endgame']))
  })
})
