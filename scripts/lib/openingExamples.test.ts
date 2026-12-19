import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { bareSan, goodPuzzle, materialBalance, punished, trapsIn } from './openingExamples.ts'

const moves = (text: string): string[] =>
  text
    .split(/\s+/)
    .filter((token) => token && !/^\d+\.+$/.test(token))
    .map((token) => token.replace(/^\d+\.+/, ''))

/** The position before each move, and after the last. */
function fensOf(sans: readonly string[]): string[] {
  const chess = new Chess()
  const fens = [chess.fen()]
  for (const san of sans) {
    chess.move(san)
    fens.push(chess.fen())
  }
  return fens
}

describe('trap matching', () => {
  it('finds Scholar’s mate', () => {
    const game = moves('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#')
    expect(trapsIn(game)).toEqual([{ trap: 'scholars-mate', victim: 'black', ply: 6, mistakePly: 5 }])
  })

  it('needs the mate when the trap is a mate', () => {
    const game = moves('1. e4 e5 2. Bc4 Nc6 3. Qh5 g6 4. Qxf7+ Kxf7')
    expect(trapsIn(game)).toEqual([])
  })

  it('finds Fool’s mate', () => {
    expect(trapsIn(moves('1. f3 e5 2. g4 Qh4#'))).toEqual([
      { trap: 'fools-mate', victim: 'white', ply: 3, mistakePly: 2 },
    ])
  })

  it('finds Légal’s mate', () => {
    const game = moves('1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5#')
    expect(trapsIn(game)).toEqual([{ trap: 'legals-mate', victim: 'black', ply: 9, mistakePly: 9 }])
  })

  it('finds the Blackburne Shilling bait being taken', () => {
    const game = moves('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2')
    expect(trapsIn(game).map((hit) => hit.trap)).toEqual(['blackburne-shilling'])
  })

  it('needs the setting: Nxe5 Qg5 without the knight on d4 is something else', () => {
    expect(trapsIn(moves('1. e4 e5 2. Nf3 d6 3. Bc4 Qg5 4. Nxe5 Qg5'))).toEqual([])
  })

  it('finds Noah’s Ark only when the bishop is then taken', () => {
    const line =
      '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 d6 5. d4 b5 6. Bb3 Nxd4 7. Nxd4 exd4 8. Qxd4 c5 9. Qd5 Be6 10. Qc6+ Bd7 11. Qd5 c4'
    expect(trapsIn(moves(`${line} 12. O-O cxb3`)).map((hit) => hit.trap)).toEqual(['noahs-ark'])
    expect(trapsIn(moves(`${line} 12. Bxc4 bxc4`))).toEqual([])
  })

  it('strips check and annotation marks', () => {
    expect(bareSan('Qxf7#')).toBe('Qxf7')
    expect(bareSan('Nd5+!?')).toBe('Nd5')
  })
})

describe('material and punishment', () => {
  it('counts material from either side', () => {
    expect(materialBalance('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'white')).toBe(0)
    expect(materialBalance('rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'white')).toBe(9)
    expect(materialBalance('rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'black')).toBe(-9)
  })

  it('a move that loses a piece within a few moves is punished', () => {
    // 3.Ng5? hangs the knight to the queen on d8 (after 1...e5 the e-pawn has left e7).
    const game = moves('1. e4 e5 2. Nf3 Nc6 3. Ng5 Qxg5 4. d4 Qg6 5. dxe5 Nxe5')
    expect(punished(fensOf(game), 4, false)).toBe(true)
    const quiet = moves('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6')
    expect(punished(fensOf(quiet), 2, false)).toBe(false)
  })

  it('a move followed by being mated is punished', () => {
    const game = moves('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#')
    expect(punished(fensOf(game), 5, true)).toBe(true)
    expect(punished(fensOf(game), 4, true)).toBe(false)
  })
})

describe('the puzzle filter', () => {
  it('is strict from 1000 and looser below', () => {
    const solid = { deviation: 80, popularity: 90, plays: 2000 }
    expect(goodPuzzle({ rating: 1100, ...solid })).toBe(true)
    expect(goodPuzzle({ rating: 1100, ...solid, plays: 500 })).toBe(false)
    expect(goodPuzzle({ rating: 800, ...solid, plays: 500 })).toBe(true)
    expect(goodPuzzle({ rating: 800, ...solid, plays: 150 })).toBe(false)
    expect(goodPuzzle({ rating: 500, ...solid, plays: 150, deviation: 105 })).toBe(true)
    expect(goodPuzzle({ rating: 500, ...solid, popularity: 70 })).toBe(false)
  })
})
