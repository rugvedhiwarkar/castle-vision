import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { INITIAL_FEN } from '@/lib/chess/position'
import {
  materialBalance,
  materialSentence,
  mistakeReason,
  pawnWeaknesses,
  stepNotes,
  type MistakeFacts,
} from './whyItMatters'

/** The position after playing `sans` from `fen`. */
function after(fen: string, ...sans: string[]): string {
  const chess = new Chess(fen)
  for (const san of sans) chess.move(san)
  return chess.fen()
}

const uciOf = (fen: string, san: string) => {
  const move = new Chess(fen).move(san)
  return `${move.from}${move.to}${move.promotion ?? ''}`
}

/** 1.e4 d5 2.exd5 Nf6: White is a pawn up for now. */
const SCANDINAVIAN = after(INITIAL_FEN, 'e4', 'd5', 'exd5', 'Nf6')

describe('material and pawns', () => {
  it('counts material from White’s side and says it in words', () => {
    expect(materialBalance(INITIAL_FEN)).toBe(0)
    expect(materialBalance(SCANDINAVIAN)).toBe(1)
    expect(materialSentence(0)).toBe('Material is level.')
    expect(materialSentence(-3)).toBe('Black is a piece up.')
  })

  it('finds doubled and isolated pawns', () => {
    const damaged = after(SCANDINAVIAN, 'Nc3', 'Nxd5', 'Nf3', 'Nxc3', 'bxc3')
    expect(pawnWeaknesses(damaged, 'white')).toEqual({ doubled: ['c'], isolated: ['a'] })
    expect(pawnWeaknesses(INITIAL_FEN, 'white')).toEqual({ doubled: [], isolated: [] })
  })
})

describe('stepNotes', () => {
  it('gives the material after a capture and the pawn damage of a recapture', () => {
    const before = after(SCANDINAVIAN, 'Nc3', 'Nxd5', 'Nf3')
    const take = after(before, 'Nxc3')
    expect(stepNotes(before, take, 'd5c3')).toContain('Black is a piece up.')
    const back = after(take, 'bxc3')
    expect(stepNotes(take, back, 'b2c3')).toEqual([
      'Material is level.',
      'That leaves White with doubled pawns on the c-file and an isolated pawn on the a-file.',
    ])
  })

  it('names a valuable piece a move attacks', () => {
    // 1.e4 d5 2.exd5 Qxd5 3.Nc3: the knight attacks the queen.
    const before = after(INITIAL_FEN, 'e4', 'd5', 'exd5', 'Qxd5')
    expect(stepNotes(before, after(before, 'Nc3'), 'b1c3')).toEqual(['It attacks the queen on d5.'])
  })
})

const facts = (overrides: Partial<MistakeFacts>): MistakeFacts => ({
  san: 'Nc3',
  color: 'white',
  fenBefore: SCANDINAVIAN,
  fenAfter: after(SCANDINAVIAN, 'Nc3'),
  endAfter: after(SCANDINAVIAN, 'Nc3'),
  best: { san: 'd4', fenAfter: after(SCANDINAVIAN, 'd4'), end: after(SCANDINAVIAN, 'd4') },
  reply: null,
  owner: 'white',
  ...overrides,
})

const reasonText = (input: MistakeFacts) => mistakeReason(input).text

describe('mistakeReason', () => {
  it('says which kind of reason it found', () => {
    expect(mistakeReason(facts({})).kind).toBe('activity')
    expect(mistakeReason(facts({ endAfter: after(SCANDINAVIAN, 'Nc3', 'Nxd5') })).kind).toBe('material')
  })

  it('puts material lost first', () => {
    const lostPawn = after(SCANDINAVIAN, 'Nc3', 'Nxd5')
    expect(reasonText(facts({ endAfter: lostPawn }))).toBe(
      'After Nc3, Stockfish’s line leaves you a pawn worse off than after d4.',
    )
  })

  it('names pawn damage the better move avoids', () => {
    const damaged = after(SCANDINAVIAN, 'Nc3', 'Nxd5', 'Nf3', 'Nxc3', 'bxc3')
    const kept = after(SCANDINAVIAN, 'd4', 'Nxd5', 'Nf3', 'g6', 'Be2')
    expect(reasonText(facts({ endAfter: damaged, best: { san: 'd4', fenAfter: kept, end: kept } }))).toBe(
      'After Nc3, Stockfish’s line leaves you with doubled pawns on the c-file and an isolated pawn on the a-file; d4 avoids that.',
    )
  })

  it('names a piece left loose that the reply takes', () => {
    const before = '4k3/8/8/b7/8/2N5/1P6/5K2 w - - 0 1'
    const played = after(before, 'b3')
    const reply = { san: 'Bxc3', uci: uciOf(played, 'Bxc3'), fenAfter: after(played, 'Bxc3') }
    const quiet = after(before, 'Ne2')
    expect(
      reasonText(
        facts({
          san: 'b3',
          fenBefore: before,
          fenAfter: played,
          endAfter: played,
          reply,
          best: { san: 'Ne2', fenAfter: quiet, end: quiet },
        }),
      ),
    ).toBe('b3 leaves your knight on c3 loose, and Bxc3 takes it.')
  })

  it('names time lost to an attack on the queen, from the opponent’s side when it was their move', () => {
    const before = after(INITIAL_FEN, 'e4', 'd5', 'exd5')
    const played = after(before, 'Qxd5')
    const reply = { san: 'Nc3', uci: 'b1c3', fenAfter: after(played, 'Nc3') }
    const developed = after(before, 'Nf6')
    expect(
      reasonText({
        san: 'Qxd5',
        color: 'black',
        fenBefore: before,
        fenAfter: played,
        endAfter: played,
        best: { san: 'Nf6', fenAfter: developed, end: developed },
        reply,
        owner: 'white',
      }),
    ).toBe('Qxd5 lets you gain time: Nc3 attacks Black’s queen, so it has to move again.')
  })

  it('names a double attack the reply makes', () => {
    // Morphy's Opera Game: after 6...Nf6, Qb3 hits b7 and f7 at once.
    const before = after(
      INITIAL_FEN,
      'e4',
      'e5',
      'Nf3',
      'd6',
      'd4',
      'Bg4',
      'dxe5',
      'Bxf3',
      'Qxf3',
      'dxe5',
      'Bc4',
    )
    const played = after(before, 'Nf6')
    const reply = { san: 'Qb3', uci: 'f3b3', fenAfter: after(played, 'Qb3') }
    const better = after(before, 'Qd7')
    expect(
      reasonText({
        san: 'Nf6',
        color: 'black',
        fenBefore: before,
        fenAfter: played,
        endAfter: played,
        best: { san: 'Qd7', fenAfter: better, end: better },
        reply,
        owner: null,
      }),
    ).toBe('Nf6 allows Qb3, which attacks the pawn on b7 and the pawn on f7 at once.')
  })

  it('falls back on activity when nothing concrete stands out', () => {
    expect(reasonText(facts({}))).toBe(
      'Stockfish prefers d4: the difference is in how active the pieces are rather than in material.',
    )
  })
})
