import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { parsePlacement } from '@/lib/chess/pieceMoves'
import { applyMove } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import {
  fewestMoves,
  goalMove,
  legalMoves,
  meetsGoal,
  squaresAnswer,
  type BasicsExercise,
  type MoveExercise,
  type PositionFact,
} from './exercises'
import { runBoard, runReducer, startRun, type RunAction, type RunState } from './run'
import { BASICS_SETS } from './sets'
import { remarkFor } from './words'

const ALL = Object.values(BASICS_SETS).flat()

const factHolds = (fen: string, fact: PositionFact): boolean => {
  const chess = new Chess(fen)
  const moves = chess.moves({ verbose: true })
  switch (fact) {
    case 'check':
      return chess.inCheck()
    case 'checkmate':
      return chess.isCheckmate()
    case 'stalemate':
      return chess.isStalemate()
    case 'castle-kingside':
      return moves.some((move) => move.isKingsideCastle())
    case 'castle-queenside':
      return moves.some((move) => move.isQueensideCastle())
    case 'en-passant':
      return moves.some((move) => move.isEnPassant())
    case 'insufficient-material':
      return chess.isInsufficientMaterial()
  }
}

describe('the exercise sets', () => {
  it('give every exercise a unique id', () => {
    const ids = ALL.map((exercise) => exercise.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('can finish every route, in one to seven moves', () => {
    const routes = ALL.filter((exercise) => exercise.kind === 'reach' || exercise.kind === 'capture')
    const unfit = routes.filter((exercise) => {
      const fewest = fewestMoves(exercise)
      return fewest === null || fewest < 1 || fewest > 7
    })
    expect(unfit.map(({ id }) => id)).toEqual([])
  })

  it('ask for squares that exist', () => {
    const wrong = ALL.filter(
      (exercise) =>
        exercise.kind === 'squares' &&
        (squaresAnswer(exercise).length === 0 ||
          (exercise.of !== undefined && !parsePlacement(exercise.board).has(exercise.of))),
    )
    expect(wrong.map(({ id }) => id)).toEqual([])
  })

  it('answer every yes-or-no question as the rules do', () => {
    const wrong = ALL.filter(
      (exercise) =>
        exercise.kind === 'yesno' &&
        exercise.fact !== undefined &&
        factHolds(exercise.fen, exercise.fact) !== exercise.answer,
    )
    expect(wrong.map(({ id }) => id)).toEqual([])
  })

  it('have a legal move that reaches every goal, and only legal listed moves', () => {
    const moves = ALL.filter((exercise): exercise is MoveExercise => exercise.kind === 'move')
    expect(moves.filter((exercise) => goalMove(exercise) === null).map(({ id }) => id)).toEqual([])
    const illegal = moves.flatMap(({ id, fen, goal }) =>
      typeof goal === 'object'
        ? goal.moves.filter((uci) => applyMove(fen, parseUci(uci)) === null).map((uci) => `${id} ${uci}`)
        : [],
    )
    expect(illegal).toEqual([])
  })
})

const moveExercise = (fen: string, goal: MoveExercise['goal']): MoveExercise => ({
  kind: 'move',
  id: 'x',
  fen,
  goal,
  prompt: '',
  explanation: '',
})

describe('meetsGoal', () => {
  const exercise = moveExercise

  it('tells the three ways out of check apart', () => {
    const block = '4r2k/8/8/8/8/8/R7/4K3 w - - 0 1'
    expect(meetsGoal(exercise(block, 'escape-block'), parseUci('a2e2'))).toBe(true)
    expect(meetsGoal(exercise(block, 'escape-block'), parseUci('e1d1'))).toBe(false)
    expect(meetsGoal(exercise(block, 'escape-king'), parseUci('e1d1'))).toBe(true)
    const capture = '7k/8/8/4r3/8/2B5/8/4K3 w - - 0 1'
    expect(meetsGoal(exercise(capture, 'escape-capture'), parseUci('c3e5'))).toBe(true)
    expect(meetsGoal(exercise(capture, 'escape-capture'), parseUci('e1d2'))).toBe(false)
  })

  it('knows mate from stalemate, and castling and en passant when it sees them', () => {
    const mate = '7k/4Q3/6K1/8/8/8/8/8 w - - 0 1'
    expect(meetsGoal(exercise(mate, 'mate'), parseUci('e7e8'))).toBe(true)
    expect(meetsGoal(exercise(mate, 'mate'), parseUci('e7f7'))).toBe(false)
    const castle = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/RN2K2R w KQkq - 0 1'
    expect(meetsGoal(exercise(castle, 'castle'), parseUci('e1g1'))).toBe(true)
    expect(meetsGoal(exercise(castle, 'castle'), parseUci('e1f1'))).toBe(false)
    const passant = 'k7/8/8/3pP3/8/8/8/K7 w - d6 0 2'
    expect(meetsGoal(exercise(passant, 'en-passant'), parseUci('e5d6'))).toBe(true)
    expect(meetsGoal(exercise(passant, 'en-passant'), parseUci('e5e6'))).toBe(false)
  })

  it('shows a queen when the goal is to promote', () => {
    expect(goalMove(exercise('7k/4P3/8/8/8/8/8/K7 w - - 0 1', 'promote'))).toEqual(parseUci('e7e8q'))
    expect(legalMoves('7k/4P3/8/8/8/8/8/K7 w - - 0 1').filter((move) => move.promotion)).toHaveLength(4)
  })
})

const run = (queue: readonly BasicsExercise[], actions: readonly RunAction[]): RunState =>
  actions.reduce((state, action) => runReducer(queue, state, action), startRun(queue))

describe('runReducer', () => {
  const reach: BasicsExercise = {
    kind: 'reach',
    id: 'r',
    board: '8/8/8/8/8/8/8/R7',
    from: 'a1',
    target: 'h8',
    prompt: '',
  }

  it('counts the fewest moves as right and a longer route as playable', () => {
    const fast = run(
      [reach],
      [
        { type: 'move', move: parseUci('a1a8') },
        { type: 'move', move: parseUci('a8h8') },
      ],
    )
    expect(fast.phase).toMatchObject({ kind: 'answered', outcome: 'right' })
    const slow = run(
      [reach],
      [
        { type: 'move', move: parseUci('a1a4') },
        { type: 'move', move: parseUci('a4h4') },
        { type: 'move', move: parseUci('h4h8') },
      ],
    )
    expect(slow.phase).toMatchObject({ kind: 'answered', outcome: 'playable' })
    expect(slow.answers).toHaveLength(1)
  })

  it('ignores moves the piece can’t make, and starts again on request', () => {
    const state = run([reach], [{ type: 'move', move: parseUci('a1b2') }])
    expect(state.moves).toBe(0)
    const moved = run([reach], [{ type: 'move', move: parseUci('a1a4') }, { type: 'restart' }])
    expect(moved).toMatchObject({ moves: 0, mover: 'a1', board: reach.board })
  })

  it('judges taps once checked, and a single square at once', () => {
    const many: BasicsExercise = { kind: 'squares', id: 's', board: '8/8/8/8/8/8/8/N7', of: 'a1', prompt: '' }
    const right = run(
      [many],
      [{ type: 'tap', square: 'b3' }, { type: 'tap', square: 'c2' }, { type: 'check' }],
    )
    expect(right.phase).toMatchObject({ kind: 'answered', outcome: 'right' })
    const changed = run(
      [many],
      [{ type: 'tap', square: 'b3' }, { type: 'tap', square: 'b3' }, { type: 'check' }],
    )
    expect(changed.phase).toMatchObject({ kind: 'answered', outcome: 'miss' })
    const one: BasicsExercise = {
      kind: 'squares',
      id: 'o',
      board: '8/8/8/8/8/8/8/8',
      squares: ['e4'],
      prompt: '',
    }
    expect(run([one], [{ type: 'tap', square: 'e5' }]).phase).toMatchObject({ outcome: 'miss' })
  })

  it('judges answers and moves, then moves on to the end', () => {
    const queue = BASICS_SETS['check'] ?? []
    const [first, , , escape] = queue
    expect(first?.kind).toBe('yesno')
    let state = run(queue, [{ type: 'choose', answer: true }])
    expect(state.phase).toMatchObject({ outcome: 'right' })
    state = runReducer(queue, state, { type: 'next' })
    state = runReducer(queue, state, { type: 'choose', answer: true })
    expect(state.phase).toMatchObject({ outcome: 'miss' })
    expect(escape?.kind).toBe('move')
    let finished = startRun([queue[4] as BasicsExercise])
    finished = runReducer([queue[4] as BasicsExercise], finished, { type: 'move', move: parseUci('e1d1') })
    expect(finished.phase).toMatchObject({ kind: 'answered', outcome: 'miss' })
    expect(runBoard(queue[4] as BasicsExercise, finished).shapes).toContainEqual({
      orig: 'a2',
      dest: 'e2',
      brush: 'green',
    })
    finished = runReducer([queue[4] as BasicsExercise], finished, { type: 'next' })
    expect(finished.phase.kind).toBe('finished')
  })

  it('lets only the moving piece move on a board of loose pieces', () => {
    const state = startRun([reach])
    expect([...(runBoard(reach, state).movable?.dests.keys() ?? [])]).toEqual(['a1'])
    expect(runBoard(reach, state).highlights.get('h8')).toBe('target')
  })
})

describe('remarkFor', () => {
  it('says how many moves, and how few it could have been', () => {
    const exercise = BASICS_SETS['rook']?.[1] as BasicsExercise
    expect(remarkFor(exercise, 'playable', { kind: 'path', moves: 3, fewest: 2 })).toContain('done in 2')
    expect(remarkFor(exercise, 'right', { kind: 'path', moves: 2, fewest: 2 })).toContain('fewest')
  })

  it('always gives the reason of a yes-or-no question', () => {
    const exercise = BASICS_SETS['check']?.[0] as BasicsExercise
    expect(remarkFor(exercise, 'miss', { kind: 'yesno', choice: false })).toContain('e-file')
  })
})
