import { describe, expect, it } from 'vitest'
import { applySan, INITIAL_FEN } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { findMentions, type Mentions } from './mentions'

/** The position after `sans` from the start, and the one before the last of them. */
function after(...sans: string[]): { fen: string; previousFen: string } {
  let fen = INITIAL_FEN
  let previousFen = INITIAL_FEN
  for (const san of sans) {
    const next = applySan(fen, san)
    if (!next) throw new Error(`Illegal move ${san}`)
    previousFen = fen
    fen = next.fen
  }
  return { fen, previousFen }
}

const VIENNA = ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'exf4']
/** After 4.e5 Ng8, White to move. */
const NG8 = after(...VIENNA, 'e5', 'Ng8')

const NONE: Mentions = { arrows: [], checks: [], squares: [] }
const mentions = (text: string, board: { fen: string; previousFen?: string }, player: Color = 'white') =>
  findMentions(text, { ...board, player })

describe('findMentions', () => {
  it('tints the squares the coach names, capitalised or not', () => {
    expect(mentions('G4, h5, d5 and e4 all drop it.', after(...VIENNA, 'e5'))).toEqual({
      ...NONE,
      squares: ['g4', 'h5', 'd5', 'e4'],
    })
  })

  it('reads nothing into words that only look like squares', () => {
    expect(mentions('Open the f-file and castle. The B-team plays a4b.', NG8)).toEqual(NONE)
  })

  it('tints the square of a piece named with its square, whether or not it stands there', () => {
    expect(mentions('It hits my knight on f6, and a queen on e2 pins it.', after(...VIENNA, 'e5'))).toEqual({
      ...NONE,
      squares: ['f6', 'e2'],
    })
    const exchanged = after(...VIENNA, 'e5', 'Ng8', 'Nf3', 'd6', 'd4', 'dxe5')
    expect(mentions('My e5 pawn and the f4 pawn.', exchanged)).toEqual({ ...NONE, squares: ['e5', 'f4'] })
    const d4 = after(...VIENNA, 'e5', 'Ng8', 'Nf3', 'd6', 'd4')
    expect(mentions('Now my pawn attacks yours on d4.', d4)).toEqual({ ...NONE, squares: ['d4'] })
  })

  it('tints the square of "my" and "your" pieces only when exactly one fits', () => {
    expect(mentions('Your queen and my knight.', NG8)).toEqual({ ...NONE, squares: ['d1'] })
    expect(mentions('Your d-pawn opens the way for your dark-squared bishop.', NG8)).toEqual({
      ...NONE,
      squares: ['d2', 'c1'],
    })
  })

  it('reads "my" as the coach’s side and "your" as the player’s', () => {
    expect(mentions('My queen and your queen.', NG8, 'black')).toEqual({ ...NONE, squares: ['d1', 'd8'] })
  })

  it('skips a piece that may be the one just captured', () => {
    const taken = after(...VIENNA, 'e5', 'Ng8', 'Nf3', 'Nc6', 'd4', 'Bb4', 'd5', 'Bxc3+')
    expect(mentions('I take your knight with check.', taken)).toEqual(NONE)
  })

  it('draws an arrow for a move exactly one piece can make', () => {
    const d4 = after(...VIENNA, 'e5', 'Ng8', 'Nf3', 'd6', 'd4')
    expect(mentions('Then bishop takes f4, and castle.', d4)).toEqual({
      ...NONE,
      arrows: [{ from: 'c1', to: 'f4', color: 'white' }],
    })
  })

  it('draws a check with its line to the king', () => {
    expect(mentions('If you push your d-pawn first, my queen checks from h4.', NG8)).toEqual({
      arrows: [{ from: 'd8', to: 'h4', color: 'black' }],
      checks: [{ from: 'h4', to: 'e1' }],
      squares: ['d2'],
    })
    expect(mentions('Then Bb5+ wins time.', after('e4', 'd6'))).toEqual({
      ...NONE,
      arrows: [{ from: 'f1', to: 'b5', color: 'white' }],
      checks: [{ from: 'b5', to: 'e8' }],
    })
  })

  it('draws the road of a move not possible yet, when only one piece could make it', () => {
    expect(mentions('One thing to watch: my queen check from h4.', after())).toEqual({
      ...NONE,
      arrows: [{ from: 'd8', to: 'h4', color: 'black' }],
      checks: [{ from: 'h4', to: 'e1' }],
    })
    expect(mentions('Later my rook to h4.', after('e4', 'e5'))).toEqual({
      ...NONE,
      arrows: [{ from: 'h8', to: 'h4', color: 'black' }],
    })
  })

  it('reads moves in notation, the move number telling whose they are', () => {
    const position = after(...VIENNA, 'e5', 'Ng8', 'Nf3', 'Nc6', 'd4')
    expect(mentions('After 5...Nc6 6.d4 comes 6...Bb4 or 7.Bxf4, or d6.', position)).toEqual({
      ...NONE,
      arrows: [
        { from: 'f8', to: 'b4', color: 'black' },
        { from: 'c1', to: 'f4', color: 'white' },
      ],
      squares: ['c6', 'd4', 'd6'],
    })
  })

  it('tints the square of a move it cannot pin on one piece', () => {
    expect(mentions('My knight to e7.', after('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'd6'))).toEqual({
      ...NONE,
      squares: ['e7'],
    })
  })

  it('tints the square of a move already made', () => {
    const queen = after('e4', 'd5', 'exd5', 'Qxd5')
    expect(mentions('Queen takes d5.', queen)).toEqual({ ...NONE, squares: ['d5'] })
    expect(mentions('Your queen to d5.', queen, 'black')).toEqual({ ...NONE, squares: ['d5'] })
    expect(mentions('Pawn takes f6.', after('e4', 'd5', 'e5', 'Nf6', 'exf6'))).toEqual({
      ...NONE,
      squares: ['f6'],
    })
  })

  it('takes a piece on the square for the one to be captured, unless it has just arrived', () => {
    const position = after('e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'd6')
    expect(mentions('Knight takes c6.', position)).toEqual({
      ...NONE,
      arrows: [{ from: 'd4', to: 'c6', color: 'white' }],
    })
  })

  it('reads a move without "my" or "your" as the speaker’s', () => {
    const d6 = after(...VIENNA, 'e5', 'Ng8', 'Nf3', 'd6')
    expect(mentions('I play pawn to d6, attacking your pawn on e5.', d6)).toEqual({
      ...NONE,
      squares: ['d6', 'e5'],
    })
  })
})
