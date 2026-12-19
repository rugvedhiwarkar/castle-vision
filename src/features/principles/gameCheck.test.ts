import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { Score } from '@/features/analysis/engine/uci'
import { INITIAL_FEN } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { openingSlips, slipText, type OpeningSlip } from './gameCheck'

/** A game from SAN moves, as the check receives it. */
function game(sans: string, color: Color, scores?: (Score | null)[]) {
  const chess = new Chess()
  const moves: string[] = []
  const list = sans.split(' ')
  for (const san of list) moves.push(chess.move(san).lan)
  return { startFen: INITIAL_FEN, moves, sans: list, color, scores }
}

const kinds = (slips: readonly OpeningSlip[]) => slips.map((slip) => `${slip.kind}@${slip.moveNumber}`)

const cp = (value: number): Score => ({ kind: 'cp', value })

describe('openingSlips', () => {
  it('finds an early queen and a piece moved twice', () => {
    const slips = openingSlips(game('e4 e5 Qh5 Nc6 Qf3 Nf6', 'white'))
    expect(kinds(slips)).toEqual(['early-queen@2', 'same-piece-twice@3'])
    expect(slips[0]).toMatchObject({ principle: 'queen-home', san: 'Qh5' })
  })

  it('leaves out a rule break the engine finds harmless', () => {
    const scores = [cp(20), cp(30), cp(25), cp(20)]
    expect(openingSlips(game('e4 e5 Qh5 Nc6', 'white', scores))).toEqual([])
  })

  it('reports an f-pawn move only on the engine’s word', () => {
    expect(openingSlips(game('e4 e5 Nc3 Nf6 f4', 'white'))).toEqual([])
    const costly = [cp(20), cp(20), cp(20), cp(20), cp(20), cp(-120)]
    expect(kinds(openingSlips(game('e4 e5 Nc3 Nf6 f4', 'white', costly)))).toEqual(['f-pawn@3'])
  })

  it('counts edge-pawn moves', () => {
    expect(kinds(openingSlips(game('e4 e5 a3 Nc6 h3 Nf6 a4 d5', 'white')))).toEqual(['edge-pawns@4'])
  })

  it('finds a piece left undefended and taken at once', () => {
    const slips = openingSlips(game('e4 e5 Nf3 Nc6 d4 Bc5 dxc5', 'black'))
    expect(slips.find((slip) => slip.kind === 'loose-piece')).toMatchObject({
      moveNumber: 3,
      san: 'Bc5',
      squares: ['c5'],
    })
  })

  it('notes minor pieces still at home by move 10, and an uncastled king in an open centre by move 12', () => {
    const slips = openingSlips(
      game(
        'd4 d5 c4 dxc4 e4 e5 dxe5 Qxd1+ Kxd1 Nc6 f4 Be6 Nf3 O-O-O+ Ke1 Nh6 a3 Be7 h3 Rhe8 g4 Ng8 b3 Bf8',
        'white',
      ),
    )
    // The king walk answered a check, which breaks no rule; castling was still lost by move 12.
    expect(kinds(slips)).toEqual(['undeveloped@10', 'uncastled@12'])
    const home = slips.find((slip) => slip.kind === 'undeveloped')
    if (!home) throw new Error('No undeveloped slip')
    expect(home.squares).toEqual(['b1', 'c1', 'f1'])
    expect(slipText(home)).toBe(
      'By move 10, your knight on b1, bishop on c1 and bishop on f1 were still at home.',
    )
  })

  it('flags an uncastled king only when the centre is open', () => {
    const open = game(
      'e4 e5 d4 exd4 Qxd4 Nc6 Qe3 Nf6 Nc3 Bb4 Bd2 O-O Bd3 d6 Nge2 Re8 a3 Ba5 b4 Bb6 h3 Ne5 g4 Nxd3+',
      'white',
    )
    expect(openingSlips(open).some((slip) => slip.kind === 'uncastled')).toBe(true)
    const closed = game(
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 Nbd2 a6 Bb3 Ba7 h3 h6 Nf1 O-O Ng3 Re8 Be3 Be6 Qd2 Qd7',
      'white',
    )
    expect(openingSlips(closed).some((slip) => slip.kind === 'uncastled')).toBe(false)
  })

  it('checks only games from the starting position', () => {
    expect(openingSlips({ ...game('e4 e5 Qh5', 'white'), startFen: '8/8/8/8/8/8/8/K6k w - - 0 1' })).toEqual(
      [],
    )
  })
})
