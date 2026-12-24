import { applyMove, sideToMove } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { parseUci, sameMove, toUci, type UciMove } from '@/lib/chess/uci'
import type { AnalysisGame } from '@/features/analysis/components/AnalysisBoard'

/** A puzzle in Lichess format: `fen` is the position *before* the opponent's setup move `moves[0]`. */
export interface Puzzle {
  id: string
  fen: string
  moves: readonly string[]
  rating: number
  themes: readonly string[]
}

/** A puzzle resolved into the line the player actually solves. */
export interface PuzzleLine {
  id: string
  initialFen: string
  setupMove: UciMove
  /** Position after the setup move: the player is to move. */
  startFen: string
  player: Color
  /** Alternating player moves and opponent replies, starting with the player. */
  solution: readonly UciMove[]
}

export type PuzzlePhase = 'setup' | 'awaiting-player' | 'awaiting-reply' | 'solved' | 'failed'

export interface PuzzleState {
  phase: PuzzlePhase
  fen: string
  /** Index into `solution` of the next move to be played. */
  ply: number
  lastMove: UciMove | null
  /**
   * The incorrect move that failed the puzzle: one mistake is enough (Woodpecker scoring). Where wrong moves may be
   * tried again, the latest wrong try at the current move.
   */
  mistake: UciMove | null
  /** Help asked for the current move: 1 names the piece, 2 shows the whole move. */
  hint: HintLevel
  /** Any hint or the solution was used; the puzzle then no longer counts as solved. */
  assisted: boolean
  /** The player asked for the solution instead of moving. */
  gaveUp: boolean
  /** How each of the player's correct moves was found, in order. */
  marks: readonly MoveMark[]
}

/** A move found at the first try, or after a hint or a wrong try. */
export type MoveMark = 'first' | 'helped'

export type HintLevel = 0 | 1 | 2

export class InvalidPuzzleError extends Error {
  constructor(id: string, reason: string) {
    super(`Puzzle ${id} is invalid: ${reason}`)
    this.name = 'InvalidPuzzleError'
  }
}

/** Validates a puzzle by replaying its full line, and resolves the player's perspective. */
export function preparePuzzle(puzzle: Puzzle): PuzzleLine {
  const [setup, ...rest] = puzzle.moves.map(parseUci)
  if (!setup || rest.length === 0)
    throw new InvalidPuzzleError(puzzle.id, 'needs a setup move and a solution')

  const afterSetup = applyMove(puzzle.fen, setup)
  if (!afterSetup) throw new InvalidPuzzleError(puzzle.id, 'illegal setup move')

  let fen = afterSetup.fen
  for (const move of rest) {
    const next = applyMove(fen, move)
    if (!next) throw new InvalidPuzzleError(puzzle.id, 'illegal move in solution')
    fen = next.fen
  }

  return {
    id: puzzle.id,
    initialFen: puzzle.fen,
    setupMove: setup,
    startFen: afterSetup.fen,
    player: sideToMove(afterSetup.fen),
    solution: rest,
  }
}

/**
 * The side the player solves for, read from the FEN alone (no move replay), so it is
 * cheap enough to filter the whole pool by colour: the setup move belongs to the side
 * to move, and the player answers it.
 */
export const puzzlePlayer = (puzzle: Pick<Puzzle, 'fen'>): Color =>
  puzzle.fen.split(' ')[1] === 'b' ? 'white' : 'black'

export const initialPuzzleState = (line: PuzzleLine): PuzzleState => ({
  phase: 'setup',
  fen: line.initialFen,
  ply: 0,
  lastMove: null,
  mistake: null,
  hint: 0,
  assisted: false,
  gaveUp: false,
  marks: [],
})

export function playSetup(line: PuzzleLine, state: PuzzleState): PuzzleState {
  if (state.phase !== 'setup') return state
  return { ...state, phase: 'awaiting-player', fen: line.startFen, lastMove: line.setupMove }
}

/** Position before `solution[ply]` is played. */
export function positionAtPly(line: PuzzleLine, ply: number): string {
  let fen = line.startFen
  for (const move of line.solution.slice(0, ply)) {
    const next = applyMove(fen, move)
    if (!next) throw new InvalidPuzzleError(line.id, 'illegal move in solution')
    fen = next.fen
  }
  return fen
}

/**
 * Plays the player's move. Any move that matches the solution or delivers checkmate is
 * accepted (puzzles can have several mating moves on the final ply); anything else fails.
 * With `retry`, a wrong move is taken back instead and the player may try again. Illegal moves
 * leave the state untouched.
 */
export function submitMove(
  line: PuzzleLine,
  state: PuzzleState,
  move: UciMove,
  { retry = false }: { retry?: boolean } = {},
): PuzzleState {
  if (state.phase !== 'awaiting-player') return state
  const applied = applyMove(state.fen, move)
  const expected = line.solution[state.ply]
  if (!applied || !expected) return state

  if (!sameMove(move, expected) && !applied.isCheckmate) {
    if (retry) return { ...state, mistake: move, assisted: true }
    return { ...state, phase: 'failed', fen: applied.fen, lastMove: move, mistake: move }
  }

  const ply = state.ply + 1
  const finished = applied.isCheckmate || ply >= line.solution.length
  return {
    ...state,
    phase: finished ? 'solved' : 'awaiting-reply',
    fen: applied.fen,
    ply,
    lastMove: move,
    mistake: null,
    hint: 0,
    marks: [...state.marks, state.hint > 0 || state.mistake ? 'helped' : 'first'],
  }
}

/**
 * Raises the hint for the current move one level: first the piece to move, then the move
 * itself. Any hint marks the puzzle as assisted, as on Chess.com, so it is rated as a miss.
 */
export function requestHint(state: PuzzleState): PuzzleState {
  if (state.phase !== 'awaiting-player' || state.hint === 2) return state
  return { ...state, hint: state.hint === 0 ? 1 : 2, assisted: true }
}

/** The move the current hint points at, or null when no hint is showing. */
export function hintedMove(line: PuzzleLine, state: PuzzleState): UciMove | null {
  if (state.phase !== 'awaiting-player' || state.hint === 0) return null
  return line.solution[state.ply] ?? null
}

/** Gives up on the puzzle: it fails without a wrong move, and the solution is played out. */
export function giveUp(state: PuzzleState): PuzzleState {
  if (state.phase !== 'awaiting-player') return state
  return { ...state, phase: 'failed', hint: 0, assisted: true, gaveUp: true }
}

/** Solved on the player's own: no mistake, no hint, no revealed solution. */
export const solvedUnaided = (state: PuzzleState): boolean => state.phase === 'solved' && !state.assisted

/** Plays the opponent's scripted reply. */
export function playReply(line: PuzzleLine, state: PuzzleState): PuzzleState {
  if (state.phase !== 'awaiting-reply') return state
  const reply = line.solution[state.ply]
  const applied = reply && applyMove(state.fen, reply)
  if (!reply || !applied) throw new InvalidPuzzleError(line.id, 'missing or illegal reply')
  const ply = state.ply + 1
  return {
    ...state,
    phase: ply >= line.solution.length ? 'solved' : 'awaiting-player',
    fen: applied.fen,
    ply,
    lastMove: reply,
  }
}

export interface SolutionStep {
  fen: string
  move: UciMove
}

/** The remaining solution from `ply`, as successive positions for playback. */
export function solutionSteps(line: PuzzleLine, fromPly: number): SolutionStep[] {
  let fen = positionAtPly(line, fromPly)
  return line.solution.slice(fromPly).map((move) => {
    const next = applyMove(fen, move)
    if (!next) throw new InvalidPuzzleError(line.id, 'illegal move in solution')
    fen = next.fen
    return { fen, move }
  })
}

export const isFinished = (state: PuzzleState): boolean =>
  state.phase === 'solved' || state.phase === 'failed'

/** The puzzle for the analysis board: its whole line, shown from the position the player faced. */
export const puzzleAnalysis = (line: PuzzleLine): AnalysisGame => ({
  fen: line.initialFen,
  moves: [line.setupMove, ...line.solution].map(toUci),
  ply: 1,
  orientation: line.player,
})
