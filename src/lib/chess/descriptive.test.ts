import { describe, expect, it } from 'vitest'
import { INITIAL_FEN } from './position'
import { descriptiveToSan, replayDescriptive } from './descriptive'
import { diagramPlacement, placementOf } from './textDiagram'

const san = (fen: string, text: string) => {
  const result = descriptiveToSan(fen, text)
  return result.ok ? result.san : result.reason
}

/** Tartakower–Burn, Carlsbad 1911, as printed in Lasker's book (game 1), to 8...Castles. */
const TARTAKOWER_BURN = [
  'P-K4',
  'P-K4',
  'P-KB4',
  'B-B4',
  'Kt-KB3',
  'P-Q3',
  'PxP',
  'PxP',
  'P-B3',
  'Kt-QB3',
  'P-QKt4',
  'B-Kt3',
  'B-Kt5',
  'Kt-B3',
  'KtxP',
  'Castles!',
]

/** The book's diagram 100, the position after 8...Castles in that game. */
const DIAGRAM_100 = `
        ---------------------------------------
     8 | #R |    | #B | #Q |    | #R | #K |    |
       |---------------------------------------|
     7 | #P | #P | #P |    |    | #P | #P | #P |
       |---------------------------------------|
     6 |    | #B |#Kt |    |    |#Kt |    |    |
       |---------------------------------------|
     5 |    | ^B |    |    | ^Kt|    |    |    |
       |---------------------------------------|
     4 |    | ^P |    |    | ^P |    |    |    |
       |---------------------------------------|
     3 |    |    | ^P |    |    |    |    |    |
       |---------------------------------------|
     2 | ^P |    |    | ^P |    |    | ^P | ^P |
       |---------------------------------------|
     1 | ^R | ^Kt| ^B | ^Q | ^K |    |    | ^R |
        ---------------------------------------
         A    B    C    D    E    F    G    H
`.split('\n')

describe('descriptiveToSan', () => {
  it('reads squares from the mover’s side', () => {
    expect(san(INITIAL_FEN, 'P-K4')).toBe('e4')
    expect(san('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'P-K4')).toBe('e5')
    expect(san(INITIAL_FEN, 'Kt-KB3')).toBe('Nf3')
    expect(san(INITIAL_FEN, 'N-QB3')).toBe('Nc3')
  })

  it('settles a half-named file from the legal moves', () => {
    // After 1.e4 e5, "B-B4" can only be Bc4.
    expect(san('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'B-B4')).toBe('Bc4')
  })

  it('reads captures by what they take, pawns by their file, and origins in brackets', () => {
    // 1.e4 d5: "PxP" is exd5.
    expect(san('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'PxP')).toBe('exd5')
    expect(san('4k3/8/8/8/8/8/8/R3K2R w - - 0 1', 'QR-Q1')).toBe('Rd1')
    expect(san('4k3/8/8/8/8/8/R7/R3K3 w - - 0 1', 'R(R2)-K2ch')).toBe('Re2+')
  })

  it('castles short by default, long when asked, and fixes a scanned l for 1', () => {
    const both = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    expect(san(both, 'Castles')).toBe('O-O')
    expect(san(both, 'Castles QR')).toBe('O-O-O')
    expect(san(both, 'O-O-O')).toBe('O-O-O')
    expect(san(both, 'Castles.')).toBe('O-O')
    expect(san('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'K-Bl')).toBe('Kf1')
  })

  it('uses a written check to choose, and refuses what stays ambiguous or illegal', () => {
    // Two rooks can go to d1, and neither gives check.
    expect(descriptiveToSan('4k3/8/8/8/8/8/4K3/R6R w - - 0 1', 'R-Q1')).toMatchObject({
      ok: false,
      reason: 'ambiguous',
    })
    // "B-B4" is Bc4 or Bf4: only Bc4 gives check.
    const bishops = '8/5k2/8/8/8/6B1/4B3/4K3 w - - 0 1'
    expect(san(bishops, 'B-B4ch')).toBe('Bc4+')
    expect(san(bishops, 'B-B4')).toBe('Bf4')
    expect(san(INITIAL_FEN, 'P-K5')).toBe('illegal')
    expect(san(INITIAL_FEN, 'hello')).toBe('unreadable')
  })
})

describe('replayDescriptive and diagramPlacement', () => {
  it('replays a game from the book into the position of its diagram', () => {
    const game = replayDescriptive(INITIAL_FEN, TARTAKOWER_BURN)
    expect(game.error).toBeNull()
    expect(game.sans.slice(-2)).toEqual(['Nxe5', 'O-O'])
    expect(placementOf(game.fen)).toBe(diagramPlacement(DIAGRAM_100))
  })

  it('finds a moved piece by the side it started on, and a capture printed as a move', () => {
    // 1.Nf3 Nf6 2.Nc3 Nc6 3.Nd5: "QKt" is now on the d-file, still the queen's knight.
    const game = replayDescriptive(INITIAL_FEN, [
      'Kt-KB3',
      'Kt-KB3',
      'Kt-QB3',
      'Kt-QB3',
      'QKt-Q5',
      'P-K3',
      'QKt-K3',
    ])
    expect(game.error).toBeNull()
    expect(game.sans.at(-1)).toBe('Ne3')
    expect(san('3r2k1/3R4/8/8/8/8/8/6K1 w - - 0 1', 'R-Q8ch')).toBe('Rxd8+')
    expect(san('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPPQPPP/RNB1KBNR b KQkq e3 0 3', 'PxP, e.p.')).toBe('dxe3')
  })

  it('settles an ambiguous move by the moves that follow', () => {
    // "PxP" is dxc5 or dxe5; only after dxc5 can White later play "P-B6".
    const fen = '4k3/8/8/2p1p3/3P4/8/8/4K3 w - - 0 1'
    expect(descriptiveToSan(fen, 'PxP')).toMatchObject({ ok: false, reason: 'ambiguous' })
    const game = replayDescriptive(fen, ['PxP', 'K-K2', 'P-B6'])
    expect(game.error).toBeNull()
    expect(game.sans).toEqual(['dxc5', 'Ke7', 'c6'])
    expect(game.settled).toEqual([{ ply: 1, text: 'PxP', san: 'dxc5', candidates: ['dxc5', 'dxe5'] }])
  })

  it('stops at the first move it cannot read', () => {
    const game = replayDescriptive(INITIAL_FEN, ['P-K4', 'P-K9'])
    expect(game.sans).toEqual(['e4'])
    expect(game.error).toMatchObject({ ply: 2, text: 'P-K9' })
  })

  it('reads a diagram’s placement and rejects a broken one', () => {
    expect(diagramPlacement(DIAGRAM_100)).toBe('r1bq1rk1/ppp2ppp/1bn2n2/1B2N3/1P2P3/2P5/P2P2PP/RNBQK2R')
    expect(diagramPlacement(DIAGRAM_100.slice(0, 6))).toBeNull()
  })
})
