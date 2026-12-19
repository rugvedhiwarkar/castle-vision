import type { BoardShape, MovableConfig, SquareHighlight } from '@/components/chessboard/Chessboard'
import { applyMove, isInCheck, legalDestinations, sideToMove } from '@/lib/chess/position'
import type { Color, Square } from '@/lib/chess/square'
import type { UciMove } from '@/lib/chess/uci'
import {
  fewestMoves,
  goalMove,
  isComplete,
  meetsGoal,
  moverDestinations,
  moverOf,
  playOnBoard,
  squaresAnswer,
  type BasicsExercise,
} from './exercises'

/**
 * A run of the beginners' exercises, one after another, as a plain reducer. Reach and capture
 * exercises are played out move by move and always end in success: the fewest moves count as
 * right, more as playable. The others are answered once and judged at once.
 */

export type Outcome = 'right' | 'playable' | 'miss'

export type AnswerDetail =
  | { kind: 'path'; moves: number; fewest: number }
  | { kind: 'squares'; tapped: readonly Square[]; answer: readonly Square[] }
  | { kind: 'yesno'; choice: boolean }
  | { kind: 'move'; played: UciMove; shown: UciMove | null }

export type RunPhase =
  { kind: 'playing' } | { kind: 'answered'; outcome: Outcome; detail: AnswerDetail } | { kind: 'finished' }

export interface BasicsAnswer {
  exercise: BasicsExercise
  outcome: Outcome
}

export interface RunState {
  index: number
  phase: RunPhase
  /** Reach and capture: the board as it stands, the moving piece's square and the moves so far. */
  board: string | null
  mover: Square | null
  moves: number
  lastMove: UciMove | null
  /** Squares exercises: the squares tapped so far, in order. */
  tapped: readonly Square[]
  answers: readonly BasicsAnswer[]
}

export type RunAction =
  | { type: 'move'; move: UciMove }
  | { type: 'tap'; square: Square }
  | { type: 'check' }
  | { type: 'choose'; answer: boolean }
  /** Reach and capture: back to the starting board. */
  | { type: 'restart' }
  | { type: 'next' }

const freshExercise = (exercise: BasicsExercise | undefined) => {
  const path = exercise && (exercise.kind === 'reach' || exercise.kind === 'capture')
  return {
    phase: exercise ? ({ kind: 'playing' } as const) : ({ kind: 'finished' } as const),
    board: path ? exercise.board : null,
    mover: path ? moverOf(exercise) : null,
    moves: 0,
    lastMove: null,
    tapped: [],
  }
}

export const startRun = (queue: readonly BasicsExercise[]): RunState => ({
  index: 0,
  answers: [],
  ...freshExercise(queue[0]),
})

const answered = (
  state: RunState,
  exercise: BasicsExercise,
  outcome: Outcome,
  detail: AnswerDetail,
): RunState => ({
  ...state,
  phase: { kind: 'answered', outcome, detail },
  answers: [...state.answers, { exercise, outcome }],
})

const sameSet = (a: readonly Square[], b: readonly Square[]): boolean =>
  a.length === b.length && a.every((square) => b.includes(square))

function judgeSquares(
  state: RunState,
  exercise: BasicsExercise & { kind: 'squares' },
  tapped: readonly Square[],
) {
  const answer = squaresAnswer(exercise)
  return answered({ ...state, tapped }, exercise, sameSet(tapped, answer) ? 'right' : 'miss', {
    kind: 'squares',
    tapped,
    answer,
  })
}

export function runReducer(queue: readonly BasicsExercise[], state: RunState, action: RunAction): RunState {
  const exercise = queue[state.index]
  if (!exercise) return state
  if (action.type === 'next') {
    if (state.phase.kind !== 'answered') return state
    const index = state.index + 1
    return { ...state, index, ...freshExercise(queue[index]) }
  }
  if (state.phase.kind !== 'playing') return state

  switch (action.type) {
    case 'move': {
      const { move } = action
      if (exercise.kind === 'move') {
        const right = meetsGoal(exercise, move)
        if (!applyMove(exercise.fen, move)) return state
        return answered(state, exercise, right ? 'right' : 'miss', {
          kind: 'move',
          played: move,
          shown: right ? null : goalMove(exercise),
        })
      }
      if ((exercise.kind !== 'reach' && exercise.kind !== 'capture') || !state.board || !state.mover)
        return state
      if (move.from !== state.mover) return state
      if (!moverDestinations(state.board, state.mover).get(move.from)?.includes(move.to)) return state
      const board = playOnBoard(state.board, move.from, move.to)
      const next = { ...state, board, mover: move.to, moves: state.moves + 1, lastMove: move }
      if (!isComplete(exercise, board, move.to)) return next
      const fewest = fewestMoves(exercise) ?? next.moves
      return answered(next, exercise, next.moves <= fewest ? 'right' : 'playable', {
        kind: 'path',
        moves: next.moves,
        fewest,
      })
    }
    case 'tap': {
      if (exercise.kind !== 'squares') return state
      const tapped = state.tapped.includes(action.square)
        ? state.tapped.filter((square) => square !== action.square)
        : [...state.tapped, action.square]
      // A single square is judged as soon as it is tapped: there is nothing to add.
      if (squaresAnswer(exercise).length === 1 && tapped.length === 1)
        return judgeSquares(state, exercise, tapped)
      return { ...state, tapped }
    }
    case 'check':
      return exercise.kind === 'squares' ? judgeSquares(state, exercise, state.tapped) : state
    case 'choose':
      if (exercise.kind !== 'yesno') return state
      return answered(state, exercise, action.answer === exercise.answer ? 'right' : 'miss', {
        kind: 'yesno',
        choice: action.answer,
      })
    case 'restart':
      return exercise.kind === 'reach' || exercise.kind === 'capture'
        ? { ...state, ...freshExercise(exercise) }
        : state
  }
}

export interface RunBoard {
  fen: string
  orientation: Color
  turnColor: Color
  check: boolean
  lastMove: readonly [Square, Square] | null
  movable: MovableConfig | null
  highlights: ReadonlyMap<Square, SquareHighlight>
  shapes: readonly BoardShape[]
  /** Squares exercises: taps select squares instead of moving pieces. */
  selecting: boolean
}

const pair = (move: UciMove | null): readonly [Square, Square] | null => (move ? [move.from, move.to] : null)

/** What the board shows for the current exercise. */
export function runBoard(exercise: BasicsExercise, state: RunState): RunBoard {
  const highlights = new Map<Square, SquareHighlight>()
  const shapes: BoardShape[] = []
  const playing = state.phase.kind === 'playing'
  const detail = state.phase.kind === 'answered' ? state.phase.detail : null

  switch (exercise.kind) {
    case 'reach':
    case 'capture': {
      const board = state.board ?? exercise.board
      if (exercise.kind === 'reach' && !detail) highlights.set(exercise.target, 'target')
      if (detail && state.mover) highlights.set(state.mover, 'correct')
      return {
        fen: board,
        orientation: 'white',
        turnColor: 'white',
        check: false,
        lastMove: pair(state.lastMove),
        movable:
          playing && state.mover ? { color: 'white', dests: moverDestinations(board, state.mover) } : null,
        highlights,
        shapes,
        selecting: false,
      }
    }
    case 'squares': {
      if (detail?.kind === 'squares') {
        for (const square of detail.tapped)
          highlights.set(square, detail.answer.includes(square) ? 'correct' : 'wrong')
        for (const square of detail.answer)
          if (!detail.tapped.includes(square)) shapes.push({ orig: square, brush: 'green' })
      } else for (const square of state.tapped) highlights.set(square, 'hint')
      return {
        fen: exercise.board,
        orientation: 'white',
        turnColor: 'white',
        check: false,
        lastMove: null,
        movable: null,
        highlights,
        shapes,
        selecting: playing,
      }
    }
    case 'yesno':
    case 'move': {
      const side = sideToMove(exercise.fen)
      let fen = exercise.fen
      let lastMove: readonly [Square, Square] | null = null
      if (detail?.kind === 'move') {
        fen = applyMove(exercise.fen, detail.played)?.fen ?? exercise.fen
        lastMove = pair(detail.played)
        highlights.set(
          detail.played.to,
          state.phase.kind === 'answered' && state.phase.outcome === 'right' ? 'correct' : 'wrong',
        )
        if (detail.shown) shapes.push({ orig: detail.shown.from, dest: detail.shown.to, brush: 'green' })
      }
      return {
        fen,
        orientation: side,
        turnColor: sideToMove(fen),
        check: isInCheck(fen),
        lastMove,
        movable:
          playing && exercise.kind === 'move'
            ? { color: side, dests: legalDestinations(exercise.fen) }
            : null,
        highlights,
        shapes,
        selecting: false,
      }
    }
  }
}
