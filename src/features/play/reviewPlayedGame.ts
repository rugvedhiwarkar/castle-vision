import { gameFromMaia } from '@/features/games/maiaImport'
import { gamePath } from '@/features/games/paths'
import { queueForReview } from '@/features/games/store'
import type { Game } from './game'

/**
 * Sends a finished game from the Play page to Your games for the coach's review, queued
 * for analysis straight away; returns the review page's address, or null for an unfinished game.
 */
export async function reviewPlayedGame(game: Game): Promise<string | null> {
  const imported = gameFromMaia(game)
  if (!imported) return null
  await queueForReview(imported, Date.now())
  return gamePath(imported.id)
}
