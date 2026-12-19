import type { Rng } from '@/lib/random'
import type { Puzzle } from '../puzzle'

/**
 * Puzzle Storm: solve as many puzzles as possible against a three-minute clock. Puzzles
 * start easy and climb in rating; a mistake costs time and the combo, while a streak of
 * correct moves earns time back. Pure state machine; timestamps are injected.
 */

export const STORM_DURATION_MS = 180_000
export const MISTAKE_PENALTY_MS = 10_000

/** Combo milestones and the seconds each earns; past the last, every 10 moves earn 10 s. */
const COMBO_BONUSES: readonly (readonly [combo: number, seconds: number])[] = [
  [5, 3],
  [12, 5],
  [20, 7],
  [30, 10],
]
const LATE_COMBO_STEP = 10
const LATE_COMBO_SECONDS = 10

/** Time earned on reaching exactly `combo` correct moves in a row. */
export function comboBonusMs(combo: number): number {
  const milestone = COMBO_BONUSES.find(([at]) => at === combo)
  if (milestone) return milestone[1] * 1000
  const last = COMBO_BONUSES.at(-1)?.[0] ?? Number.POSITIVE_INFINITY
  return combo > last && (combo - last) % LATE_COMBO_STEP === 0 ? LATE_COMBO_SECONDS * 1000 : 0
}

/** The next milestone after `combo`, for the combo meter. */
export function nextComboMilestone(combo: number): { at: number; from: number; seconds: number } {
  let from = 0
  for (const [at, seconds] of COMBO_BONUSES) {
    if (combo < at) return { at, from, seconds }
    from = at
  }
  const last = from
  const steps = Math.floor((combo - last) / LATE_COMBO_STEP)
  return {
    at: last + (steps + 1) * LATE_COMBO_STEP,
    from: last + steps * LATE_COMBO_STEP,
    seconds: LATE_COMBO_SECONDS,
  }
}

// ---------- The run ----------

export const RUN_LENGTH = 150
const START_RATING = 700
const RATING_STEP = 15
const MAX_RATING = 2500
/** Short puzzles only (setup move plus at most three of the player's), to keep the pace. */
const MAX_PLIES = 6
const RATING_WINDOWS = [40, 100, 250, Number.POSITIVE_INFINITY]

/** The rating the run aims for at position `index`. */
export const stormRatingAt = (index: number): number =>
  Math.min(MAX_RATING, START_RATING + index * RATING_STEP)

export interface StormPuzzle {
  id: string
  rating: number
}

/** A fresh run: puzzles of steadily rising rating, chosen at random without repeats. */
export function buildStormRun(pool: readonly Puzzle[], rng: Rng, length = RUN_LENGTH): StormPuzzle[] {
  const short = pool.filter((puzzle) => puzzle.moves.length <= MAX_PLIES)
  const candidates = short.length >= length ? short : [...pool]
  const used = new Set<string>()
  const run: StormPuzzle[] = []

  for (let index = 0; index < length; index++) {
    const target = stormRatingAt(index)
    for (const window of RATING_WINDOWS) {
      const near = candidates.filter(
        (puzzle) => !used.has(puzzle.id) && Math.abs(puzzle.rating - target) <= window,
      )
      const choice = near[Math.floor(rng() * near.length)]
      if (choice) {
        used.add(choice.id)
        run.push({ id: choice.id, rating: choice.rating })
        break
      }
    }
  }
  return run
}

// ---------- State machine ----------

export interface StormResult {
  puzzleId: string
  rating: number
  solved: boolean
  /** Time spent on the puzzle. */
  ms: number
}

/** The latest change to the clock, shown briefly beside it. */
export interface ClockChange {
  ms: number
  at: number
}

export interface StormState {
  phase: 'ready' | 'playing' | 'over'
  run: readonly StormPuzzle[]
  index: number
  startedAt: number | null
  deadline: number | null
  endedAt: number | null
  puzzleStartedAt: number | null
  /** The current puzzle is finished and the next one is about to load. */
  advancing: boolean
  combo: number
  bestCombo: number
  /** Correct moves played. */
  moves: number
  errors: number
  results: readonly StormResult[]
  clockChange: ClockChange | null
}

export type StormAction =
  /** A puzzle's position is ready for the player; the first one starts the clock. */
  | { type: 'puzzle-started'; at: number }
  | { type: 'correct-move'; at: number }
  | { type: 'puzzle-finished'; at: number; solved: boolean }
  /** Load the next puzzle after a finished one. */
  | { type: 'advance'; at: number }
  | { type: 'tick'; at: number }
  /** The player ends the run early. */
  | { type: 'end'; at: number }

export const initialStormState = (run: readonly StormPuzzle[]): StormState => ({
  phase: 'ready',
  run,
  index: 0,
  startedAt: null,
  deadline: null,
  endedAt: null,
  puzzleStartedAt: null,
  advancing: false,
  combo: 0,
  bestCombo: 0,
  moves: 0,
  errors: 0,
  results: [],
  clockChange: null,
})

const over = (state: StormState, at: number): StormState => ({
  ...state,
  phase: 'over',
  endedAt: state.deadline === null ? at : Math.min(at, state.deadline),
})

const expired = (state: StormState, at: number): boolean => state.deadline !== null && at >= state.deadline

export function stormReducer(state: StormState, action: StormAction): StormState {
  if (state.phase === 'over') return state
  const { at } = action

  if (action.type === 'puzzle-started') {
    if (state.phase === 'ready') {
      return {
        ...state,
        phase: 'playing',
        startedAt: at,
        deadline: at + STORM_DURATION_MS,
        puzzleStartedAt: at,
      }
    }
    return expired(state, at) ? over(state, at) : { ...state, puzzleStartedAt: at }
  }

  if (state.phase !== 'playing') return state
  if (expired(state, at) || action.type === 'end') return over(state, at)
  if (action.type === 'tick') return state

  switch (action.type) {
    case 'correct-move': {
      const combo = state.combo + 1
      const bonus = comboBonusMs(combo)
      return {
        ...state,
        combo,
        bestCombo: Math.max(state.bestCombo, combo),
        moves: state.moves + 1,
        deadline: (state.deadline ?? at) + bonus,
        clockChange: bonus > 0 ? { ms: bonus, at } : state.clockChange,
      }
    }
    case 'puzzle-finished': {
      if (state.advancing) return state
      const puzzle = state.run[state.index]
      if (!puzzle) return over(state, at)
      const result: StormResult = {
        puzzleId: puzzle.id,
        rating: puzzle.rating,
        solved: action.solved,
        ms: Math.max(0, Math.round(at - (state.puzzleStartedAt ?? at))),
      }
      const next: StormState = { ...state, advancing: true, results: [...state.results, result] }
      if (action.solved) return next
      const penalised: StormState = {
        ...next,
        combo: 0,
        errors: state.errors + 1,
        deadline: (state.deadline ?? at) - MISTAKE_PENALTY_MS,
        clockChange: { ms: -MISTAKE_PENALTY_MS, at },
      }
      return expired(penalised, at) ? over(penalised, at) : penalised
    }
    case 'advance': {
      if (!state.advancing) return state
      const index = state.index + 1
      const next: StormState = { ...state, index, advancing: false, puzzleStartedAt: null }
      return index >= state.run.length ? over(next, at) : next
    }
  }
}

export const remainingMs = (state: StormState, at: number): number =>
  state.deadline === null ? STORM_DURATION_MS : Math.max(0, state.deadline - (state.endedAt ?? at))

export interface StormSummary {
  score: number
  moves: number
  errors: number
  /** Share of moves that were correct, 0–1. */
  accuracy: number
  bestCombo: number
  durationMs: number
  /** Rating of the hardest puzzle solved, or null. */
  highest: number | null
  /** Average time per solved puzzle. */
  averageMs: number | null
}

export function summarizeStorm(state: StormState): StormSummary {
  const solved = state.results.filter((result) => result.solved)
  const total = state.moves + state.errors
  return {
    score: solved.length,
    moves: state.moves,
    errors: state.errors,
    accuracy: total === 0 ? 0 : state.moves / total,
    bestCombo: state.bestCombo,
    durationMs: state.startedAt === null ? 0 : (state.endedAt ?? state.startedAt) - state.startedAt,
    highest: solved.length === 0 ? null : Math.max(...solved.map((result) => result.rating)),
    averageMs:
      solved.length === 0 ? null : solved.reduce((sum, result) => sum + result.ms, 0) / solved.length,
  }
}
