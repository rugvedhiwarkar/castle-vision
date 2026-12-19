import { isAnalysed, type Game } from '@/features/games/model'
import type { OwnPuzzle } from '@/features/games/puzzles/model'
import { positionsOf, summaryOf, whiteWinPercent } from '@/features/games/review'
import type { Color } from '@/lib/chess/square'

/**
 * What the owner's analysed games say about their play, as plain numbers: the facts the
 * training plan is built from and the coach's commentary is written from.
 */

export const PHASES = ['opening', 'middlegame', 'endgame'] as const
export type Phase = (typeof PHASES)[number]

/** Moves before this many plies count as the opening. */
const OPENING_PLIES = 24
/** A position with this many pieces or fewer (kings and pawns aside) is an endgame. */
const ENDGAME_PIECES = 6
/** A position the owner wins more often than this (as a percentage) is "winning". */
const WINNING_PERCENT = 80
/** Time trouble: under this many milliseconds, or under a tenth of the starting clock. */
const LOW_CLOCK_MS = 30_000

/** Themes that describe a puzzle's shape rather than a tactic to learn. */
const SHAPE_THEMES = new Set([
  'opening',
  'middlegame',
  'endgame',
  'oneMove',
  'short',
  'long',
  'veryLong',
  'advantage',
  'crushing',
  'equality',
  'mate',
])

/** The phase of play: pieces (not pawns or kings) are counted straight from the FEN's text. */
export function phaseOf(fen: string, ply: number): Phase {
  const pieces = (fen.split(' ')[0] ?? '').replace(/[^nbrqNBRQ]/g, '').length
  if (pieces <= ENDGAME_PIECES) return 'endgame'
  return ply < OPENING_PLIES ? 'opening' : 'middlegame'
}

export interface PhaseStats {
  phase: Phase
  moves: number
  /** Winning chances (as percentage points) the owner gave away per move, on average. */
  averageLoss: number
  /** Mistakes and blunders. */
  errors: number
}

export interface Insights {
  gamesAnalysed: number
  phases: PhaseStats[]
  /** The phase with the highest average loss, given enough moves to judge. */
  weakestPhase: Phase | null
  /** Tactics in puzzles made from the owner's games, most frequent first. */
  missedThemes: { theme: string; count: number }[]
  /** Mistakes and blunders in games with clock times, and how many came in time trouble. */
  timeTrouble: { errors: number; inTimeTrouble: number } | null
  conversion: { winningGames: number; won: number } | null
}

/** Moves needed in a phase before its average says anything. */
const MIN_PHASE_MOVES = 10

const forOwner = (percent: number, color: Color) => (color === 'white' ? percent : 100 - percent)

const gamePhases = new WeakMap<Game, readonly Phase[]>()

/**
 * The phase of each move of a game, worked out once per stored game: it needs the game
 * replayed, and the insights are recomputed whenever any one game's analysis changes.
 */
function phasesOf(game: Game): readonly Phase[] {
  let phases = gamePhases.get(game)
  if (!phases) {
    phases = positionsOf(game)
      .slice(0, -1)
      .map((fen, index) => phaseOf(fen, index))
    gamePhases.set(game, phases)
  }
  return phases
}

export function gameInsights(games: readonly Game[], puzzles: readonly OwnPuzzle[]): Insights {
  const phaseTotals = new Map<Phase, { moves: number; loss: number; errors: number }>(
    PHASES.map((phase) => [phase, { moves: 0, loss: 0, errors: 0 }]),
  )
  let analysed = 0
  /** Mistakes made with the clock known, and those made in time trouble. */
  let timedErrors = 0
  let inTimeTrouble = 0
  let winningGames = 0
  let won = 0

  for (const game of games) {
    const color = game.playerColor
    const review = isAnalysed(game) ? summaryOf(game) : null
    if (!color || !review) continue
    const phases = phasesOf(game)
    analysed += 1
    const startClock = game.clocks.find(
      (clock, index) => clock !== null && review.moves[index]?.color === color,
    )
    const lowClock = startClock == null ? null : Math.max(LOW_CLOCK_MS, startClock / 10)
    for (const move of review.moves) {
      if (move.color !== color) continue
      const phase = phases[move.ply - 1] ?? 'middlegame'
      const totals = phaseTotals.get(phase)
      if (!totals) continue
      const loss = Math.max(
        0,
        forOwner(whiteWinPercent(move.before), color) - forOwner(whiteWinPercent(move.after), color),
      )
      totals.moves += 1
      totals.loss += loss
      const isError = move.judgement === 'mistake' || move.judgement === 'blunder'
      if (isError) {
        totals.errors += 1
        const clock = game.clocks[move.ply - 1]
        if (lowClock !== null && clock != null) {
          timedErrors += 1
          if (clock < lowClock) inTimeTrouble += 1
        }
      }
    }
    const reachedWinning = review.whiteWinPercents.some(
      (percent) => forOwner(percent, color) >= WINNING_PERCENT,
    )
    if (reachedWinning && game.result !== '*') {
      winningGames += 1
      if ((game.result === '1-0') === (color === 'white') && game.result !== '1/2-1/2') won += 1
    }
  }

  const phases = PHASES.map((phase): PhaseStats => {
    const totals = phaseTotals.get(phase) ?? { moves: 0, loss: 0, errors: 0 }
    return {
      phase,
      moves: totals.moves,
      averageLoss: totals.moves === 0 ? 0 : totals.loss / totals.moves,
      errors: totals.errors,
    }
  })
  const judged = phases.filter((phase) => phase.moves >= MIN_PHASE_MOVES)
  const weakest = judged.toSorted((a, b) => b.averageLoss - a.averageLoss)[0]

  const themeCounts = new Map<string, number>()
  for (const puzzle of puzzles) {
    for (const theme of puzzle.themes) {
      if (!SHAPE_THEMES.has(theme)) themeCounts.set(theme, (themeCounts.get(theme) ?? 0) + 1)
    }
  }

  return {
    gamesAnalysed: analysed,
    phases,
    weakestPhase: weakest && weakest.averageLoss > 0 ? weakest.phase : null,
    missedThemes: [...themeCounts]
      .map(([theme, count]) => ({ theme, count }))
      .toSorted((a, b) => b.count - a.count || a.theme.localeCompare(b.theme)),
    timeTrouble: timedErrors > 0 ? { errors: timedErrors, inTimeTrouble } : null,
    conversion: analysed > 0 ? { winningGames, won } : null,
  }
}
