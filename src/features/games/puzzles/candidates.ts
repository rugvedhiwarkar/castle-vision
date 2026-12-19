import { winningChances } from '@/features/analysis/evaluation'
import type { Score } from '@/features/analysis/engine'
import type { Color } from '@/lib/chess/square'
import type { Game } from '../model'
import type { GameReview } from '../review'
import type { OwnPuzzleKind } from './model'

/** A moment in a game that may make a puzzle, before Stockfish confirms it. */
export interface PuzzleCandidate {
  gameId: string
  /** Index of the owner's move in the game. */
  ply: number
  kind: OwnPuzzleKind
  player: Color
  /** Position before the opponent's move that sets the puzzle up. */
  setupFen: string
  setupMove: string
  /** Position the owner faced, after the setup move. */
  startFen: string
  playedMove: string
  rating: number
}

/** Rating given to puzzles when the owner's rating in the game is unknown. */
export const DEFAULT_PUZZLE_RATING = 1200

/** Winning chances (−1…1) from which a position counts as winning for the side to move. */
const WINNING = 0.5

/** `score`'s winning chances seen from `color`'s side. */
export const chancesFor = (score: Score, color: Color): number =>
  (color === 'white' ? 1 : -1) * winningChances(score)

/**
 * The owner's mistakes and blunders, plus their smaller slips straight after the opponent
 * erred (a punishment missed). Each needs the opponent's move before it to set the puzzle up.
 */
export function findCandidates(game: Game, review: GameReview): PuzzleCandidate[] {
  const player = game.playerColor
  if (!player) return []
  const rating = game[player].rating ?? DEFAULT_PUZZLE_RATING
  return review.moves.flatMap((move, index): PuzzleCandidate[] => {
    const setup = review.moves[index - 1]
    if (move.color !== player || !setup || !move.best) return []
    const serious = move.judgement === 'mistake' || move.judgement === 'blunder'
    const missedPunishment =
      move.judgement === 'inaccuracy' && (setup.judgement === 'mistake' || setup.judgement === 'blunder')
    if (!serious && !missedPunishment) return []
    return [
      {
        gameId: game.id,
        ply: index,
        kind: chancesFor(move.before, player) >= WINNING ? 'missed-win' : 'mistake',
        player,
        setupFen: setup.fenBefore,
        setupMove: setup.uci,
        startFen: move.fenBefore,
        playedMove: move.uci,
        rating: Math.round(rating / 10) * 10,
      },
    ]
  })
}
