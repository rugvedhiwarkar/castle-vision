import { addDays, startOfDay } from '@/lib/time'
import { setPath } from '@/features/woodpecker/paths'

/** Pure summaries for the welcome page: greeting, streak, today's tasks and the week's movers. */

const WEEK_DAYS = 7

export function greeting(name: string, now: number): string {
  const hour = new Date(now).getHours()
  const part = hour < 5 ? 'evening' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  return `Good ${part}, ${name}`
}

export interface Streak {
  /** Consecutive days with any training, up to today (or yesterday, while today is still open). */
  days: number
  trainedToday: boolean
}

/** Days in a row with training. An untrained today does not break the streak until it is over. */
export function trainingStreak(activity: Iterable<number>, now: number): Streak {
  const days = new Set<number>()
  for (const at of activity) if (at <= now) days.add(startOfDay(at))
  const today = startOfDay(now)
  const trainedToday = days.has(today)
  let count = 0
  for (let day = trainedToday ? today : addDays(today, -1); days.has(day); day = addDays(day, -1)) count += 1
  return { days: count, trainedToday }
}

export interface Task {
  id: string
  label: string
  detail: string
  done: boolean
  to: string
}

export interface TodayInput {
  /** Woodpecker sets with a goal today. */
  woodpecker: readonly { id: string; name: string; done: number; goal: number }[]
  /** Opening moves learnt so far, and how many are due now. */
  openings: { learnt: number; due: number }
  blunderPuzzles: number
  games: { imported: number; waiting: number }
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

/** What today asks for, from each area's own schedule; each task ticks itself once done. */
export function todayTasks({ woodpecker, openings, blunderPuzzles, games }: TodayInput): Task[] {
  const tasks: Task[] = woodpecker.map((set) => ({
    id: `woodpecker:${set.id}`,
    label: `Woodpecker: ${set.name}`,
    detail: `${Math.min(set.done, set.goal)}/${set.goal} puzzles today`,
    done: set.done >= set.goal,
    to: setPath(set.id),
  }))
  if (openings.learnt > 0) {
    tasks.push({
      id: 'openings',
      label: 'Opening review',
      detail: openings.due === 0 ? 'Nothing due' : `${plural(openings.due, 'move')} due`,
      done: openings.due === 0,
      to: '/openings/review',
    })
  }
  if (blunderPuzzles > 0) {
    tasks.push({
      id: 'blunders',
      label: 'Blunder puzzles',
      detail: `${plural(blunderPuzzles, 'puzzle')} to fix`,
      done: false,
      to: '/puzzles/mistakes',
    })
  }
  if (games.imported === 0) {
    tasks.push({
      id: 'games',
      label: 'Import your games',
      detail: 'Stockfish reviews them and turns your mistakes into puzzles',
      done: false,
      to: '/games',
    })
  }
  return tasks
}

export type MoverId = 'puzzle-rating' | 'accuracy' | 'solved' | 'learnt'

export interface Mover {
  id: MoverId
  label: string
  value: number
  unit: '' | '%'
  /** Change against the week before (or, for the rating, since a week ago); null without a comparison. */
  change: number | null
}

export interface MoversInput {
  /** Rated puzzle rounds, newest first, with the rating after each. */
  puzzleRounds: readonly { at: number; rating: number }[]
  puzzleRating: number
  /** The owner's accuracy in analysed games. */
  gameAccuracies: readonly { at: number; accuracy: number }[]
  /** When each puzzle was solved, from any trainer. */
  solvedAt: readonly number[]
  /** When each opening move was first learnt. */
  learntAt: readonly number[]
}

const mean = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length

/** Up to three numbers that moved this week, most telling first; areas without activity are left out. */
export function weeklyMovers(input: MoversInput, now: number): Mover[] {
  const weekStart = now - WEEK_DAYS * 86_400_000
  const lastWeekStart = weekStart - WEEK_DAYS * 86_400_000
  const inWeek = (at: number) => at > weekStart && at <= now
  const inLastWeek = (at: number) => at > lastWeekStart && at <= weekStart
  const movers: Mover[] = []

  const weekRounds = input.puzzleRounds.filter((round) => inWeek(round.at))
  if (weekRounds.length > 0) {
    const before = input.puzzleRounds.find((round) => round.at <= weekStart)
    movers.push({
      id: 'puzzle-rating',
      label: 'Puzzle rating',
      value: Math.round(input.puzzleRating),
      unit: '',
      change: before ? Math.round(input.puzzleRating - before.rating) : null,
    })
  }

  const thisWeek = mean(input.gameAccuracies.filter((game) => inWeek(game.at)).map((game) => game.accuracy))
  if (thisWeek !== null) {
    const lastWeek = mean(
      input.gameAccuracies.filter((game) => inLastWeek(game.at)).map((game) => game.accuracy),
    )
    movers.push({
      id: 'accuracy',
      label: 'Game accuracy',
      value: Math.round(thisWeek),
      unit: '%',
      change: lastWeek === null ? null : Math.round(thisWeek - lastWeek),
    })
  }

  const counted = (times: readonly number[], id: MoverId, label: string) => {
    const week = times.filter(inWeek).length
    if (week > 0)
      movers.push({ id, label, value: week, unit: '', change: week - times.filter(inLastWeek).length })
  }
  counted(input.solvedAt, 'solved', 'Puzzles solved')
  counted(input.learntAt, 'learnt', 'Opening moves learnt')

  return movers.slice(0, 3)
}
