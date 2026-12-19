import { isAnalysed, playerScore, TIME_CLASSES, type Game, type TimeClass } from '@/features/games/model'
import { positionsOf, summaryOf } from '@/features/games/review'
import { deepestName, type OpeningName, type OpeningNames } from '@/features/openings/openingNames'
import { progressOf, type MemoryBook } from '@/features/openings/progress'
import type { Card } from '@/features/openings/repertoire'
import type { Round } from '@/features/tactics/trainer/persistence'
import { cycleStats, isCycleComplete, isSetComplete, type WoodpeckerSet } from '@/features/woodpecker/model'

/** Pure summaries of every training area, for the stats page. */

const DAY_MS = 86_400_000

/** Games shown in "recent" accuracy and in the accuracy trend. */
export const RECENT_GAMES = 10

/** Plies searched for an opening name; past this, games have left named theory. */
const OPENING_PLIES = 30

export interface ScoreLine {
  played: number
  wins: number
  draws: number
  losses: number
  /** Points per game, 0–1. */
  score: number
}

const emptyScore = (): Omit<ScoreLine, 'score'> => ({ played: 0, wins: 0, draws: 0, losses: 0 })

function tally(line: Omit<ScoreLine, 'score'>, points: 0 | 0.5 | 1): void {
  line.played += 1
  if (points === 1) line.wins += 1
  else if (points === 0.5) line.draws += 1
  else line.losses += 1
}

const withScore = (line: Omit<ScoreLine, 'score'>): ScoreLine => ({
  ...line,
  score: line.played === 0 ? 0 : (line.wins + line.draws / 2) / line.played,
})

const openingLine = (line: Omit<ScoreLine, 'score'> & { eco: string; name: string }) => ({
  ...withScore(line),
  eco: line.eco,
  name: line.name,
})

const mean = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length

export interface GameStats {
  /** Games where the owner's side is known. */
  played: number
  analysed: number
  overall: ScoreLine
  averageAccuracy: number | null
  recentAccuracy: number | null
  /** The owner's accuracy per analysed game, oldest first, at most {@link RECENT_GAMES} × 3. */
  accuracyTrend: { at: number; accuracy: number }[]
  /** Average blunders and mistakes per analysed game. */
  blundersPerGame: number | null
  mistakesPerGame: number | null
  byTimeClass: (ScoreLine & { timeClass: TimeClass })[]
  /** Most played openings first. */
  byOpening: (ScoreLine & { eco: string; name: string })[]
}

/** A game's opening: the deepest named position among its first moves, which are all that is replayed. */
export const openingOfGame = (game: Game, names: OpeningNames): OpeningName | null =>
  deepestName(names, positionsOf({ ...game, moves: game.moves.slice(0, OPENING_PLIES - 1) })) ?? null

/**
 * Results by speed and opening, and the owner's accuracy. `openingOf` names a game's opening
 * (worked out ahead, see useGameOpenings); a game it cannot name yet is left out of the openings.
 */
export function gameStats(
  games: readonly Game[],
  openingOf: (game: Game) => OpeningName | null | undefined,
): GameStats {
  const owned = games.filter((game) => game.playerColor !== null && playerScore(game) !== null)
  const overall = emptyScore()
  const byTimeClass = new Map<TimeClass, Omit<ScoreLine, 'score'>>()
  const byOpening = new Map<string, Omit<ScoreLine, 'score'> & { eco: string; name: string }>()
  const analysed: { at: number; accuracy: number; blunders: number; mistakes: number }[] = []

  for (const game of owned) {
    const side = game.playerColor
    const points = playerScore(game)
    if (!side || points === null) continue
    tally(overall, points)
    const timeLine = byTimeClass.get(game.timeClass) ?? emptyScore()
    tally(timeLine, points)
    byTimeClass.set(game.timeClass, timeLine)
    const opening = openingOf(game)
    if (opening) {
      const line = byOpening.get(opening.name) ?? { ...emptyScore(), ...opening }
      tally(line, points)
      byOpening.set(opening.name, line)
    }
    const review = isAnalysed(game) ? summaryOf(game) : null
    const accuracy = review?.accuracy[side]
    if (review && accuracy != null) {
      analysed.push({
        at: game.playedAt,
        accuracy,
        blunders: review.counts[side].blunder,
        mistakes: review.counts[side].mistake,
      })
    }
  }

  analysed.sort((a, b) => a.at - b.at)
  const accuracies = analysed.map((entry) => entry.accuracy)
  return {
    played: overall.played,
    analysed: analysed.length,
    overall: withScore(overall),
    averageAccuracy: mean(accuracies),
    recentAccuracy: mean(accuracies.slice(-RECENT_GAMES)),
    accuracyTrend: analysed.slice(-RECENT_GAMES * 3).map(({ at, accuracy }) => ({ at, accuracy })),
    blundersPerGame: mean(analysed.map((entry) => entry.blunders)),
    mistakesPerGame: mean(analysed.map((entry) => entry.mistakes)),
    byTimeClass: TIME_CLASSES.flatMap((timeClass) => {
      const line = byTimeClass.get(timeClass)
      return line ? [{ timeClass, ...withScore(line) }] : []
    }),
    byOpening: [...byOpening.values()]
      .map(openingLine)
      .toSorted((a, b) => b.played - a.played || b.score - a.score || a.name.localeCompare(b.name)),
  }
}

export interface PuzzleStats {
  rating: number
  attempted: number
  solveRate: number | null
  /** Rating change over the last 30 days; null without rounds in that time. */
  change30d: number | null
}

/** `history` is newest first, as stored. */
export function puzzleStats(rating: number, history: readonly Round[], now: number): PuzzleStats {
  const solved = history.filter((round) => round.solved).length
  const cutoff = now - 30 * DAY_MS
  const recent = history.filter((round) => round.at >= cutoff)
  const oldestRecent = recent.at(-1)
  const before = history[recent.length]
  const startRating = before?.rating ?? (oldestRecent ? oldestRecent.rating : null)
  return {
    rating,
    attempted: history.length,
    solveRate: history.length === 0 ? null : solved / history.length,
    change30d: recent.length === 0 || startRating === null ? null : rating - startRating,
  }
}

export interface WoodpeckerStats {
  sets: number
  cyclesCompleted: number
  puzzlesSolved: number
  /** The most recently created unfinished set, with its current cycle. */
  current: {
    name: string
    cycle: number
    of: number
    done: number
    total: number
    accuracy: number | null
  } | null
}

export function woodpeckerStats(sets: readonly WoodpeckerSet[]): WoodpeckerStats {
  let cyclesCompleted = 0
  let puzzlesSolved = 0
  for (const set of sets) {
    for (const cycle of set.cycles) {
      if (isCycleComplete(set, cycle)) cyclesCompleted += 1
      puzzlesSolved += cycle.attempts.filter((attempt) => attempt.solved).length
    }
  }
  const active = sets.filter((set) => !isSetComplete(set)).toSorted((a, b) => b.createdAt - a.createdAt)[0]
  const cycle = active?.cycles.at(-1)
  const stats = active && cycle ? cycleStats(active, cycle) : null
  return {
    sets: sets.length,
    cyclesCompleted,
    puzzlesSolved,
    current:
      active && cycle && stats
        ? {
            name: active.name,
            cycle: active.cycles.length,
            of: active.targetCycles,
            done: cycle.attempts.length,
            total: active.puzzleIds.length,
            accuracy: stats.accuracy,
          }
        : null,
  }
}

export interface OpeningStats {
  learnt: number
  total: number
  due: number
}

export function openingStats(cards: readonly Card[], memory: MemoryBook, now: number): OpeningStats {
  const { learnt, total, due } = progressOf(cards, memory, now)
  return { learnt, total, due }
}

/** The owner's rating at each speed, from their most recent game at that speed that records it. */
export function latestRatings(
  games: readonly Game[],
): { timeClass: TimeClass; rating: number; at: number }[] {
  const latest = new Map<TimeClass, { rating: number; at: number }>()
  for (const game of games) {
    const rating = game.playerColor ? game[game.playerColor].rating : null
    if (rating === null || game.source === 'maia') continue
    const current = latest.get(game.timeClass)
    if (!current || game.playedAt > current.at) latest.set(game.timeClass, { rating, at: game.playedAt })
  }
  return TIME_CLASSES.flatMap((timeClass) => {
    const entry = latest.get(timeClass)
    return entry ? [{ timeClass, ...entry }] : []
  })
}
