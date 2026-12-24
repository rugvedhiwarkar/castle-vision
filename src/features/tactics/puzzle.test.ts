import { describe, expect, it } from 'vitest'
import { parseUci } from '@/lib/chess/uci'
import {
  InvalidPuzzleError,
  giveUp,
  hintedMove,
  initialPuzzleState,
  playReply,
  playSetup,
  positionAtPly,
  preparePuzzle,
  requestHint,
  solutionSteps,
  solvedUnaided,
  submitMove,
  type Puzzle,
  type PuzzleLine,
  type PuzzleState,
} from './puzzle'

/** Back-rank mate with two equally valid mating moves (Ra8# and Rb8#). */
const BACK_RANK: Puzzle = {
  id: 'backrank',
  fen: '7k/6pp/8/4n3/8/8/8/RR4K1 b - - 0 1',
  moves: ['e5c4', 'a1a8'],
  rating: 600,
  themes: ['mateIn1', 'backRankMate'],
}

/** Lichess puzzle 00008: three player moves with two scripted replies. */
const MULTI_MOVE: Puzzle = {
  id: '00008',
  fen: 'r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24',
  moves: ['f2g3', 'e6e7', 'b2b1', 'b3c1', 'b1c1', 'h6c1'],
  rating: 1800,
  themes: ['crushing', 'hangingPiece'],
}

const move = parseUci

function ready(puzzle: Puzzle): { line: PuzzleLine; state: PuzzleState } {
  const line = preparePuzzle(puzzle)
  return { line, state: playSetup(line, initialPuzzleState(line)) }
}

describe('preparePuzzle', () => {
  it('resolves the setup move and the player perspective', () => {
    const line = preparePuzzle(BACK_RANK)
    expect(line.player).toBe('white')
    expect(line.setupMove).toEqual(move('e5c4'))
    expect(line.solution).toEqual([move('a1a8')])
    expect(line.startFen).toBe('7k/6pp/8/8/2n5/8/8/RR4K1 w - - 1 2')
  })

  it('rejects puzzles with illegal moves', () => {
    expect(() => preparePuzzle({ ...BACK_RANK, moves: ['e5c4', 'a1h8'] })).toThrow(InvalidPuzzleError)
    expect(() => preparePuzzle({ ...BACK_RANK, moves: ['e5e4', 'a1a8'] })).toThrow(InvalidPuzzleError)
  })

  it('rejects puzzles without a solution', () => {
    expect(() => preparePuzzle({ ...BACK_RANK, moves: ['e5c4'] })).toThrow(InvalidPuzzleError)
  })
})

describe('puzzle flow', () => {
  it('starts on the initial position and plays the setup move', () => {
    const line = preparePuzzle(BACK_RANK)
    const initial = initialPuzzleState(line)
    expect(initial).toMatchObject({ phase: 'setup', fen: BACK_RANK.fen })
    expect(playSetup(line, initial)).toMatchObject({
      phase: 'awaiting-player',
      fen: line.startFen,
      lastMove: line.setupMove,
    })
  })

  it('solves with the scripted move', () => {
    const { line, state } = ready(BACK_RANK)
    expect(submitMove(line, state, move('a1a8'))).toMatchObject({ phase: 'solved', ply: 1, mistake: null })
  })

  it('accepts an alternative checkmate', () => {
    const { line, state } = ready(BACK_RANK)
    expect(submitMove(line, state, move('b1b8')).phase).toBe('solved')
  })

  it('fails on the first wrong move and records it', () => {
    const { line, state } = ready(BACK_RANK)
    const failed = submitMove(line, state, move('a1a7'))
    expect(failed).toMatchObject({ phase: 'failed', mistake: move('a1a7'), ply: 0 })
    expect(submitMove(line, failed, move('a1a8'))).toBe(failed)
  })

  it('ignores illegal moves', () => {
    const { line, state } = ready(BACK_RANK)
    expect(submitMove(line, state, move('a1h8'))).toBe(state)
  })

  it('alternates player moves with scripted replies until solved', () => {
    let { line, state } = ready(MULTI_MOVE)
    expect(line.player).toBe('white')

    state = submitMove(line, state, move('e6e7'))
    expect(state).toMatchObject({ phase: 'awaiting-reply', ply: 1 })
    expect(submitMove(line, state, move('b3c1'))).toBe(state)

    state = playReply(line, state)
    expect(state).toMatchObject({ phase: 'awaiting-player', ply: 2, lastMove: move('b2b1') })

    state = playReply(line, submitMove(line, state, move('b3c1')))
    state = submitMove(line, state, move('h6c1'))
    expect(state).toMatchObject({ phase: 'solved', ply: 5 })
  })
})

describe('hints and giving up', () => {
  it('names the piece first, then the move, and counts as assisted', () => {
    const { line, state } = ready(BACK_RANK)
    expect(hintedMove(line, state)).toBeNull()

    const piece = requestHint(state)
    expect(piece).toMatchObject({ hint: 1, assisted: true })
    expect(hintedMove(line, piece)).toEqual(move('a1a8'))

    const full = requestHint(piece)
    expect(full.hint).toBe(2)
    expect(requestHint(full)).toBe(full)
  })

  it('resets the hint for the next move but keeps the puzzle assisted', () => {
    let { line, state } = ready(MULTI_MOVE)
    state = submitMove(line, requestHint(state), move('e6e7'))
    expect(state).toMatchObject({ hint: 0, assisted: true })
    state = playReply(line, state)
    expect(hintedMove(line, state)).toBeNull()
  })

  it('does not count a hinted solve as solved unaided', () => {
    const { line, state } = ready(BACK_RANK)
    expect(solvedUnaided(submitMove(line, state, move('a1a8')))).toBe(true)
    const hinted = submitMove(line, requestHint(state), move('a1a8'))
    expect(hinted.phase).toBe('solved')
    expect(solvedUnaided(hinted)).toBe(false)
  })

  it('fails without a mistake when the player gives up', () => {
    const { state } = ready(BACK_RANK)
    expect(giveUp(state)).toMatchObject({ phase: 'failed', mistake: null, gaveUp: true, assisted: true })
  })

  it('ignores hints and giving up outside the player turn', () => {
    const line = preparePuzzle(BACK_RANK)
    const setup = initialPuzzleState(line)
    expect(requestHint(setup)).toBe(setup)
    expect(giveUp(setup)).toBe(setup)
  })
})

describe('solution helpers', () => {
  it('reconstructs positions by ply', () => {
    const line = preparePuzzle(MULTI_MOVE)
    expect(positionAtPly(line, 0)).toBe(line.startFen)
    const afterTwo = playReply(
      line,
      submitMove(line, playSetup(line, initialPuzzleState(line)), move('e6e7')),
    )
    expect(positionAtPly(line, 2)).toBe(afterTwo.fen)
  })

  it('lists the remaining solution as successive positions', () => {
    const line = preparePuzzle(MULTI_MOVE)
    const steps = solutionSteps(line, 2)
    expect(steps.map((step) => step.move)).toEqual(['b3c1', 'b1c1', 'h6c1'].map(move))
    expect(steps.at(-1)?.fen).toBe(positionAtPly(line, 5))
  })
})

describe('a puzzle whose wrong moves may be tried again', () => {
  const line = preparePuzzle(MULTI_MOVE)
  const start = playSetup(line, initialPuzzleState(line))
  const retry = { retry: true }

  it('takes a wrong move back, and marks how each move was found', () => {
    const wrong = submitMove(line, start, move('h6g6'), retry)
    expect(wrong).toMatchObject({ phase: 'awaiting-player', fen: start.fen, ply: 0, mistake: move('h6g6') })
    const found = submitMove(line, wrong, move('e6e7'), retry)
    expect(found).toMatchObject({ phase: 'awaiting-reply', mistake: null, marks: ['helped'] })
    const second = submitMove(line, playReply(line, found), move('b3c1'), retry)
    const hinted = requestHint(playReply(line, second))
    const solved = submitMove(line, hinted, move('h6c1'), retry)
    expect(solved).toMatchObject({ phase: 'solved', marks: ['helped', 'first', 'helped'] })
    expect(solvedUnaided(solved)).toBe(false)
  })

  it('still fails at the first mistake without it', () => {
    expect(submitMove(line, start, move('h6g6')).phase).toBe('failed')
  })
})
