import { describe, expect, it } from 'vitest'
import { applySan, INITIAL_FEN } from '@/lib/chess/position'
import { hangingPieces, loosePieces, readPlacement } from './board'
import { classifyMove, development, type MoveTag } from './rules'

/** The position after `moves` (SAN) from the start. */
function after(...moves: string[]): string {
  let fen = INITIAL_FEN
  for (const san of moves) {
    const played = applySan(fen, san)
    if (!played) throw new Error(`Illegal ${san} in ${fen}`)
    fen = played.fen
  }
  return fen
}

/** The tags of `san` played after `moves`. */
function tagsOf(moves: readonly string[], san: string): MoveTag[] {
  const fen = after(...moves)
  const played = applySan(fen, san)
  if (!played) throw new Error(`Illegal ${san}`)
  const facts = classifyMove(fen, played.uci)
  return [...(facts?.tags ?? [])].toSorted()
}

describe('the board reader', () => {
  it('knows what each piece attacks, blocked by pieces in the way', () => {
    const board = readPlacement(INITIAL_FEN)
    expect(board.reach('g1').toSorted()).toEqual(['e2', 'f3', 'h3'])
    expect(board.reach('c1').toSorted()).toEqual(['b2', 'd2'])
    expect(board.reach('e2').toSorted()).toEqual(['d3', 'f3'])
    expect(
      board
        .attackers('f3', 'white')
        .map((piece) => piece.square)
        .toSorted(),
    ).toEqual(['e2', 'g1', 'g2'])
  })

  it('finds hanging pieces: undefended, or attacked by something worth less', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4: the knight on d4 is defended, but a pawn could not take it.
    const board = readPlacement(after('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4'))
    expect(hangingPieces(board, 'black')).toEqual([])
    // 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6: the queen on h5 is attacked by a knight.
    const queenChased = readPlacement(after('e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6'))
    expect(hangingPieces(queenChased, 'white').map((piece) => piece.square)).toEqual(['h5'])
  })

  it('lists loose pieces, defended by nothing of their own', () => {
    const board = readPlacement(after('e4', 'e5', 'Nf3', 'Nc6', 'Bc4'))
    const loose = loosePieces(board, 'white').map((piece) => piece.square)
    // The rooks in their corners are undefended too; the knight on f3 is guarded by the g-pawn.
    expect(loose.toSorted()).toEqual(['a1', 'c4', 'h1'])
  })
})

describe('classifying opening moves', () => {
  it('a centre pawn', () => {
    expect(tagsOf([], 'e4')).toEqual(['centre-pawn'])
    expect(tagsOf([], 'd4')).toEqual(['centre-pawn'])
    expect(tagsOf(['e4'], 'e6')).toEqual([])
  })

  it('developing towards the centre, or to the rim', () => {
    expect(tagsOf(['e4', 'e5'], 'Nf3')).toEqual(['develops', 'towards-centre'])
    expect(tagsOf(['e4', 'e5'], 'Na3')).toEqual(['develops'])
    expect(tagsOf(['e4', 'e5'], 'Bc4')).toEqual(['develops', 'towards-centre'])
    // Bb5 aims through c6 at the knight that guards e5: the wider centre.
    expect(tagsOf(['e4', 'e5', 'Nf3', 'Nc6'], 'Bb5')).toEqual(['develops', 'towards-centre'])
    expect(tagsOf(['e4', 'e5'], 'Nh3')).toEqual(['develops'])
  })

  it('castling', () => {
    expect(tagsOf(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], 'O-O')).toEqual(['castles'])
  })

  it('a king walk gives up castling', () => {
    expect(tagsOf(['e4', 'e5'], 'Ke2')).toEqual(['king-walk'])
  })

  it('an early queen', () => {
    expect(tagsOf(['e4', 'e5'], 'Qh5')).toEqual(['early-queen'])
    // With three minor pieces out, the queen may come out.
    expect(tagsOf(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'Nc3', 'Nf6'], 'Qe2')).toEqual([])
  })

  it('the same piece twice, unless it is chased or takes something', () => {
    // 3.Ng5 aims at e4 and f7, moves the knight again, and hangs it to the queen on d8.
    expect(tagsOf(['e4', 'e5', 'Nf3', 'Nc6'], 'Ng5')).toEqual([
      'leaves-loose',
      'same-piece-twice',
      'towards-centre',
    ])
    expect(tagsOf(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], 'Ng5')).toEqual([
      'same-piece-twice',
      'towards-centre',
    ])
    // 3...h6 attacks the knight on g5: moving it again is forced, not a waste.
    expect(tagsOf(['e4', 'e5', 'Nf3', 'Nc6', 'Ng5', 'h6'], 'Nf3')).not.toContain('same-piece-twice')
    // In the Two Knights, 6.Bb5+ moves the bishop again, but the knight on a5 attacked it.
    expect(
      tagsOf(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5'], 'Bb5+'),
    ).not.toContain('same-piece-twice')
    expect(tagsOf(['e4', 'e5', 'Bc4', 'Nf6'], 'Bb5')).toEqual(['same-piece-twice', 'towards-centre'])
  })

  it('edge pawns and the f-pawn', () => {
    expect(tagsOf([], 'a4')).toEqual(['edge-pawn'])
    expect(tagsOf(['e4'], 'h5')).toEqual(['edge-pawn'])
    expect(tagsOf(['e4', 'e5'], 'f4')).toContain('f-pawn')
    expect(tagsOf([], 'f3')).toEqual(['f-pawn'])
  })

  it('a piece left hanging', () => {
    // After 1...e5 the queen on d8 sees g5: 3.Ng5 puts the knight en prise.
    expect(tagsOf(['e4', 'e5', 'Nf3', 'd6'], 'Ng5')).toContain('leaves-loose')
    expect(tagsOf(['e4', 'e5', 'Nf3', 'd6'], 'Bb5+')).toEqual(['develops', 'towards-centre'])
    expect(tagsOf(['e4', 'e5', 'd4', 'Nf6'], 'Bg5')).toEqual(['develops', 'towards-centre'])
    expect(tagsOf(['e4', 'e5'], 'Ba6')).toEqual(['develops', 'leaves-loose', 'towards-centre'])
    expect(tagsOf(['e4', 'e5', 'Nf3', 'd6'], 'Nxe5')).toContain('captures')
  })

  it('a trade is not a piece left hanging', () => {
    // 1.e4 e5 2.Nf3 Nf6 3.Nxe5 d6: 4.Nxf7 takes a pawn and leaves the knight hanging; 4.Nf3 is safe.
    const trap = tagsOf(['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6'], 'Nxf7')
    expect(trap).toContain('leaves-loose')
    // 3.Bxf6 gives the bishop for the knight: a trade, though the bishop can be taken.
    expect(tagsOf(['d4', 'd5', 'Bg5', 'Nf6'], 'Bxf6')).toEqual(['captures', 'towards-centre'])
  })

  it('development with tempo attacks the queen', () => {
    // 1.e4 d5 2.exd5 Qxd5 3.Nc3: the knight hits the queen.
    expect(tagsOf(['e4', 'd5', 'exd5', 'Qxd5'], 'Nc3')).toEqual([
      'attacks-queen',
      'develops',
      'towards-centre',
    ])
  })
})

describe('connecting the rooks', () => {
  it('is the move that clears the last piece off the back rank between them', () => {
    const before = [
      'e4',
      'e5',
      'Nf3',
      'Nc6',
      'Bc4',
      'Bc5',
      'O-O',
      'Nf6',
      'd3',
      'd6',
      'Be3',
      'Be6',
      'Nbd2',
      'O-O',
    ]
    expect(tagsOf(before, 'Qe2')).toContain('connects-rooks')
    expect(tagsOf(before, 'h3')).not.toContain('connects-rooks')
  })
})

describe('development', () => {
  it('counts minor pieces out, castling and connected rooks', () => {
    const fen = after('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6')
    expect(development(fen, 'white')).toEqual({
      minorsOut: 2,
      castled: true,
      rooksConnected: false,
      centreSquares: 3,
    })
    expect(development(fen, 'black').minorsOut).toBe(3)
    expect(development(INITIAL_FEN, 'white')).toEqual({
      minorsOut: 0,
      castled: false,
      rooksConnected: false,
      centreSquares: 0,
    })
  })
})

describe('pawn breaks', () => {
  it('tags a pawn that takes a pawn or steps up to attack one', () => {
    expect(tagsOf(['e4', 'd5'], 'exd5')).toContain('pawn-break')
    expect(tagsOf(['e4', 'e6', 'd4', 'd5', 'e5', 'Nc6'], 'c3')).not.toContain('pawn-break')
    expect(tagsOf(['e4', 'e6', 'd4', 'd5', 'e5'], 'c5')).toContain('pawn-break')
    expect(tagsOf(['e4', 'e6', 'd4', 'd5', 'e5'], 'f6')).toContain('pawn-break')
  })

  it('does not tag a pawn that steps up beside an enemy pawn without attacking it', () => {
    expect(tagsOf(['e4', 'e5'], 'd4')).toContain('pawn-break')
    expect(tagsOf(['e4', 'e5'], 'd3')).not.toContain('pawn-break')
  })
})
