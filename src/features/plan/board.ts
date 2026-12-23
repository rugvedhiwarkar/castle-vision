import type { SquareHighlight } from '@/components/chessboard/Chessboard'
import type { Game } from '@/features/games/model'
import { positionsOf, summaryOf } from '@/features/games/review'
import { preparePuzzle, type Puzzle } from '@/features/tactics/puzzle'
import { sideToMove } from '@/lib/chess/position'
import type { Color, Square } from '@/lib/chess/square'
import { parseUci, type UciMove } from '@/lib/chess/uci'

/** What the plan's board shows for each session: the position the player will start with. */
export interface PlanBoard {
  fen: string
  side: Color
  lastMove: UciMove | null
  highlights?: ReadonlyMap<Square, SquareHighlight>
}

/** A puzzle as it waits for the player, after the move that sets it up. */
export function puzzleBoard(puzzle: Puzzle): PlanBoard {
  const { startFen, player, setupMove } = preparePuzzle(puzzle)
  return { fen: startFen, side: player, lastMove: setupMove }
}

export const positionBoard = (fen: string): PlanBoard => ({ fen, side: sideToMove(fen), lastMove: null })

/** The position in which the player first went wrong. */
export function gameBoard(game: Game): PlanBoard | null {
  const mistake = summaryOf(game)?.moves.find(
    (move) =>
      move.color === game.playerColor && (move.judgement === 'mistake' || move.judgement === 'blunder'),
  )
  const fen = mistake && positionsOf(game)[mistake.ply - 1]
  if (!fen) return null
  const before = game.moves[mistake.ply - 2]
  return { fen, side: mistake.color, lastMove: before ? parseUci(before) : null }
}
