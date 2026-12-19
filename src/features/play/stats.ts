import { playerScore, type Game } from './game'

export interface ScoreRecord {
  played: number
  wins: number
  draws: number
  losses: number
  /** Points per game, 0–1. */
  score: number
}

export interface RatingRecord extends ScoreRecord {
  maiaRating: number
}

export interface OverallRecord extends ScoreRecord {
  /**
   * Performance rating by the linear "algorithm of 400": the average opponent rating
   * plus 400 × (wins − losses) / games. `null` until enough games are played.
   */
  performance: number | null
}

/** Games needed before a performance rating means anything. */
export const MIN_GAMES_FOR_PERFORMANCE = 5

function tally(games: readonly Game[]): ScoreRecord {
  let wins = 0
  let draws = 0
  let losses = 0
  for (const game of games) {
    const score = playerScore(game)
    if (score === 1) wins++
    else if (score === 0.5) draws++
    else if (score === 0) losses++
  }
  const played = wins + draws + losses
  return { played, wins, draws, losses, score: played === 0 ? 0 : (wins + draws / 2) / played }
}

/** Results against each Maia rating played, weakest first. */
export function recordByRating(games: readonly Game[]): RatingRecord[] {
  const byRating = new Map<number, Game[]>()
  for (const game of games) byRating.set(game.maiaRating, [...(byRating.get(game.maiaRating) ?? []), game])
  return [...byRating]
    .map(([maiaRating, group]): RatingRecord => Object.assign(tally(group), { maiaRating }))
    .filter((record) => record.played > 0)
    .toSorted((a, b) => a.maiaRating - b.maiaRating)
}

export function overallRecord(games: readonly Game[]): OverallRecord {
  const finished = games.filter((game) => game.outcome !== null)
  const record = tally(finished)
  if (record.played < MIN_GAMES_FOR_PERFORMANCE) return { ...record, performance: null }
  const averageOpponent = finished.reduce((sum, game) => sum + game.maiaRating, 0) / finished.length
  const performance = Math.round(averageOpponent + (400 * (record.wins - record.losses)) / record.played)
  return { ...record, performance }
}
