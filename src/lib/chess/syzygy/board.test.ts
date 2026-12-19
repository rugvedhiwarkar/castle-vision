import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { boardFromFen, inCheck, legalMoves, makeMove, moveUci, unmakeMove, type Board } from './board'
import fixtures from './fixtures/lichess.json'

const ours = (board: Board) => legalMoves(board).map(moveUci).toSorted()
const theirs = (fen: string) =>
  new Chess(fen)
    .moves({ verbose: true })
    .map((move) => move.lan)
    .toSorted()

/** Every position two plies deep from `fen`, compared with chess.js move by move. */
function compareTwoPlies(fen: string): string[] {
  const board = boardFromFen(fen)
  const found: string[] = []
  const chess = new Chess(fen)
  if (ours(board).join() !== theirs(fen).join()) found.push(fen)
  for (const move of legalMoves(board)) {
    const undo = makeMove(board, move)
    chess.move(moveUci(move))
    if (ours(board).join() !== theirs(chess.fen()).join()) found.push(`${fen} ${moveUci(move)}`)
    if (inCheck(board) !== chess.inCheck()) found.push(`${fen} ${moveUci(move)}: check`)
    chess.undo()
    unmakeMove(board, move, undo)
  }
  return found
}

describe('the tablebase board', () => {
  // chess.js is slow at this, so every third recorded position is enough (all seven endings).
  it('generates the same moves as chess.js, two plies deep', { timeout: 30_000 }, () => {
    const positions = [
      ...(fixtures as { fen: string }[]).filter((_, i) => i % 3 === 0).map(({ fen }) => fen),
      // Promotions with and without capture, both colours.
      'r3k3/1P6/8/8/8/8/6p1/4K2R w - - 0 1',
      'r3k3/1P6/8/8/8/8/6p1/4K2R b - - 0 1',
      // En passant, including one that would expose the king.
      '8/8/8/2k5/3Pp3/8/8/4K3 b - d3 0 1',
      '8/8/8/8/k2Pp2Q/8/8/4K3 b - d3 0 1',
      // Pins and checks by every piece.
      '4k3/4r3/8/1b6/8/3N4/4B3/4K3 w - - 0 1',
      '8/8/8/8/2n5/8/4K3/1q4k1 w - - 0 1',
    ]
    expect(positions.flatMap(compareTwoPlies)).toEqual([])
  })

  it('restores the position after taking a move back', () => {
    const fen = '8/8/8/2k5/3Pp3/8/8/4K3 b - d3 0 1'
    const board = boardFromFen(fen)
    const before = [...board.squares]
    for (const move of legalMoves(board)) unmakeMove(board, move, makeMove(board, move))
    expect([...board.squares]).toEqual(before)
    expect(board.enPassant).toBe(boardFromFen(fen).enPassant)
    expect(board.whiteToMove).toBe(false)
  })
})
