import {
  START_FEN,
  describeTermination,
  opponentName,
  replay,
  resultOf,
  type Game as MaiaGame,
} from '@/features/play/game'
import type { ImportedGame } from './model'

/** What the owner is called in their games against Maia. */
export const OWNER_NAME = 'You'

/** A finished game against Maia, ready to review. Unfinished games are not imported. */
export function gameFromMaia(game: MaiaGame): ImportedGame | null {
  if (!game.outcome) return null
  const maia = { name: opponentName(game), rating: game.maiaRating }
  const owner = { name: OWNER_NAME, rating: game.playerRating }
  return {
    id: `maia:${game.id}`,
    source: 'maia',
    url: null,
    white: game.playerColor === 'white' ? owner : maia,
    black: game.playerColor === 'white' ? maia : owner,
    playerColor: game.playerColor,
    result: resultOf(game.outcome),
    termination: describeTermination(game.outcome.termination),
    timeClass: 'unknown',
    timeControl: null,
    playedAt: game.endedAt ?? game.startedAt,
    startFen: START_FEN,
    moves: [...game.moves],
    sans: replay(game.moves).sans,
    clocks: game.moves.map(() => null),
  }
}
