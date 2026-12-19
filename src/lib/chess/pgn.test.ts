import { describe, expect, it } from 'vitest'
import { parsePgn, parsePgnGames, PgnSyntaxError, type PgnNode } from './pgn'

const mainline = (nodes: readonly PgnNode[]): string[] => {
  const sans: string[] = []
  let node = nodes[0]
  while (node) {
    sans.push(node.san)
    node = node.children[0]
  }
  return sans
}

describe('parsePgn', () => {
  it('reads headers and the main line, ignoring move numbers and the result', () => {
    const game = parsePgn('[Event "Vienna"]\n[White "Coach \\"K\\""]\n\n1. e4 e5 2.Nc3 Nf6 3... d5 1-0')
    expect(game.headers).toEqual({ Event: 'Vienna', White: 'Coach "K"' })
    expect(mainline(game.children)).toEqual(['e4', 'e5', 'Nc3', 'Nf6', 'd5'])
  })

  it('attaches variations as alternatives to the move they follow', () => {
    const game = parsePgn('1. e4 e5 2. Nc3 (2. Nf3 Nc6) (2. Bc4) Nf6')
    const e5 = game.children[0]?.children[0]
    expect(e5?.children.map((node) => node.san)).toEqual(['Nc3', 'Nf3', 'Bc4'])
    expect(e5?.children[0]?.children.map((node) => node.san)).toEqual(['Nf6'])
    expect(e5?.children[1]?.children.map((node) => node.san)).toEqual(['Nc6'])
  })

  it('supports nested variations', () => {
    const game = parsePgn('1. e4 (1. d4 d5 (1... Nf6 2. c4) 2. c4) e5')
    const d4 = game.children[1]
    expect(d4?.children.map((node) => node.san)).toEqual(['d5', 'Nf6'])
    expect(d4?.children[0]?.children[0]?.san).toBe('c4')
    expect(game.children[0]?.children[0]?.san).toBe('e5')
  })

  it('keeps comments and extracts arrows and circles', () => {
    const game = parsePgn(
      '{Welcome.} 1. e4 {Centre. [%cal Ge4d5,Re4f5] [%csl Yd5]} e5 { [%clk 0:05:00] Symmetry. }',
    )
    expect(game.comment).toBe('Welcome.')
    const e4 = game.children[0]
    expect(e4?.comment).toBe('Centre.')
    expect(e4?.shapes).toEqual([
      { orig: 'e4', dest: 'd5', brush: 'green' },
      { orig: 'e4', dest: 'f5', brush: 'red' },
      { orig: 'd5', brush: 'yellow' },
    ])
    expect(e4?.children[0]?.comment).toBe('Symmetry.')
  })

  it('keeps each comment’s drawings with its paragraph', () => {
    const game = parsePgn(
      '{[%csl Gd4]} {Welcome.} {[%csl Ye4]} 1. e4 {Centre. [%cal Ge2e4]} {Next. [%cal Rd1h5]} {[%csl Bf7]} *',
    )
    expect(game.comment).toBe('Welcome.')
    expect(game.paragraphShapes).toEqual([
      [
        { orig: 'd4', brush: 'green' },
        { orig: 'e4', brush: 'yellow' },
      ],
    ])
    const e4 = game.children[0]
    expect(e4?.comment).toBe('Centre.\n\nNext.')
    expect(e4?.paragraphShapes).toEqual([
      [{ orig: 'e2', dest: 'e4', brush: 'green' }],
      [
        { orig: 'd1', dest: 'h5', brush: 'red' },
        { orig: 'f7', brush: 'blue' },
      ],
    ])
    expect(e4?.shapes).toHaveLength(3)
  })

  it('attaches a comment opening a variation to that variation’s first move', () => {
    const game = parsePgn('1. e4 e5 ( {Or the Sicilian. [%csl Gc5]} 1... c5 ) 2. Nc3')
    const sicilian = game.children[0]?.children[1]
    expect(sicilian?.san).toBe('c5')
    expect(sicilian?.intro).toBe('Or the Sicilian.')
    expect(sicilian?.introShapes).toEqual([{ orig: 'c5', brush: 'green' }])
    expect(sicilian?.comment).toBe('')
  })

  it('converts suffix annotations and NAGs', () => {
    const game = parsePgn('1. e4! e5?! $10 2. Qh5??')
    const [e4] = game.children
    expect(e4?.san).toBe('e4')
    expect(e4?.nags).toEqual([1])
    expect(e4?.children[0]?.nags).toEqual([6, 10])
    expect(e4?.children[0]?.children[0]?.san).toBe('Qh5')
    expect(e4?.children[0]?.children[0]?.nags).toEqual([4])
  })

  it('keeps check, capture, castling and promotion notation intact', () => {
    const game = parsePgn('1. O-O-O+ exd8=Q# Nbxd7')
    expect(mainline(game.children)).toEqual(['O-O-O+', 'exd8=Q#', 'Nbxd7'])
  })

  it.each([
    ['1. e4 (e5', 'Unterminated variation'],
    ['1. e4 e5)', 'Unbalanced ")"'],
    ['(1. e4)', 'Variation before any move'],
    ['1. e4 ()', 'Empty variation'],
    ['1. e4 {open', 'Unterminated comment'],
    ['1. e4 {[%cal Ge4]}', 'Invalid shape "Ge4"'],
    ['$1 e4', 'Annotation glyph before any move'],
  ])('rejects %j', (pgn, message) => {
    expect(() => parsePgn(pgn)).toThrow(PgnSyntaxError)
    expect(() => parsePgn(pgn)).toThrow(message)
  })

  it('keeps separate comments as paragraphs and other commands by name', () => {
    const game = parsePgn(
      '{Intro one.} {Intro two.} 1. e4 {Centre. [%ask Where does the pawn go?] [%clk 0:05]} {More.}',
    )
    expect(game.comment).toBe('Intro one.\n\nIntro two.')
    const e4 = game.children[0]
    expect(e4?.comment).toBe('Centre.\n\nMore.')
    expect(e4?.commands).toEqual({ ask: 'Where does the pawn go?', clk: '0:05' })
  })
})

describe('parsePgnGames', () => {
  it('reads each game with its own headers and opening comment', () => {
    const games = parsePgnGames(`[FEN "8/8/8/8/8/8/4K3/4k3 w - - 0 1"]

{First position.} 1. Kd3 *

[FEN "8/8/8/8/8/8/3K4/4k3 w - - 0 1"]
[SetUp "1"]

{Second position.} 1. Kd3 *`)
    expect(games.map((game) => [game.headers['FEN'], game.comment, mainline(game.children)])).toEqual([
      ['8/8/8/8/8/8/4K3/4k3 w - - 0 1', 'First position.', ['Kd3']],
      ['8/8/8/8/8/8/3K4/4k3 w - - 0 1', 'Second position.', ['Kd3']],
    ])
  })

  it('reads a single game without headers as one game', () => {
    expect(parsePgnGames('1. e4 e5')).toHaveLength(1)
  })
})
