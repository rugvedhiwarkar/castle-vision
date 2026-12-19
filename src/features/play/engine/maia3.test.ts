import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BOARD_SHAPE,
  decodePolicy,
  encodeBoard,
  encodePosition,
  expectedScore,
  mirrorFen,
  mirrorUci,
  moveIndex,
  MOVE_VOCABULARY_SIZE,
} from './maia3'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'
const MODEL = 'public/models/maia3.onnx'

describe('mirrorFen', () => {
  it('flips ranks, swaps colours, side to move, castling rights and the en-passant square', () => {
    expect(mirrorFen(AFTER_E4)).toBe('rnbqkbnr/pppp1ppp/8/4p3/8/8/PPPPPPPP/RNBQKBNR w KQkq e6 0 1')
    expect(mirrorFen('r3k2r/8/8/8/8/8/8/4K3 w kq - 3 20')).toBe('4k3/8/8/8/8/8/8/R3K2R b KQ - 3 20')
    expect(mirrorFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1')).toBe('4k3/8/8/8/8/8/8/4K3 b - - 0 1')
  })

  it('is its own inverse', () => {
    expect(mirrorFen(mirrorFen(AFTER_E4))).toBe(AFTER_E4)
  })
})

describe('mirrorUci', () => {
  it('mirrors squares and keeps the promotion piece', () => {
    expect(mirrorUci('e2e4')).toBe('e7e5')
    expect(mirrorUci('a2a1q')).toBe('a7a8q')
  })
})

describe('moveIndex', () => {
  it('lays out every square pair from a1a1 and then the promotions', () => {
    expect(moveIndex('a1a1')).toBe(0)
    expect(moveIndex('a1b1')).toBe(1)
    expect(moveIndex('e2e4')).toBe(12 * 64 + 28)
    expect(moveIndex('h8h8')).toBe(4095)
    expect(moveIndex('a7a8q')).toBe(4096)
    expect(moveIndex('a7b8n')).toBe(4103)
    expect(moveIndex('h7h8n')).toBe(MOVE_VOCABULARY_SIZE - 1)
  })
})

describe('encodeBoard', () => {
  it('sets exactly one channel per occupied square', () => {
    const tokens = encodeBoard(START.split(' ')[0] ?? '')
    expect(tokens).toHaveLength(BOARD_SHAPE[0] * BOARD_SHAPE[1])
    expect(tokens.reduce((sum, value) => sum + value, 0)).toBe(32)
    const channel = (square: number, piece: number) => tokens[square * 12 + piece]
    expect(channel(0, 3)).toBe(1) // a1: white rook
    expect(channel(4, 5)).toBe(1) // e1: white king
    expect(channel(60, 11)).toBe(1) // e8: black king
    expect(channel(52, 6)).toBe(1) // e7: black pawn
  })
})

describe('encodePosition', () => {
  it('lists the legal moves with their vocabulary slots', () => {
    const { legalMoves } = encodePosition(START)
    expect(legalMoves).toHaveLength(20)
    expect(legalMoves).toContainEqual({ uci: 'e2e4', index: moveIndex('e2e4') })
  })

  it('mirrors Black-to-move positions and maps moves back to the real board', () => {
    const black = encodePosition(AFTER_E4)
    const white = encodePosition(mirrorFen(AFTER_E4))
    expect(black.tokens).toEqual(white.tokens)
    expect(black.legalMoves).toContainEqual({ uci: 'e7e5', index: moveIndex('e2e4') })
  })

  it('encodes promotions', () => {
    const { legalMoves } = encodePosition('8/P6k/8/8/8/8/8/K7 w - - 0 1')
    expect(legalMoves.filter((move) => move.uci.startsWith('a7a8')).map((move) => move.uci)).toEqual(
      expect.arrayContaining(['a7a8q', 'a7a8r', 'a7a8b', 'a7a8n']),
    )
  })
})

describe('decodePolicy', () => {
  it('normalises over legal moves only, most likely first', () => {
    const logits = new Float32Array(MOVE_VOCABULARY_SIZE).fill(50) // illegal slots must be ignored
    logits[1] = Math.log(3)
    logits[2] = Math.log(1)
    const policy = decodePolicy(logits, [
      { uci: 'x', index: 2 },
      { uci: 'y', index: 1 },
    ])
    expect(policy.map((move) => move.uci)).toEqual(['y', 'x'])
    expect(policy[0]?.probability).toBeCloseTo(0.75)
    expect(policy[1]?.probability).toBeCloseTo(0.25)
  })

  it('returns nothing when there are no legal moves', () => {
    expect(decodePolicy(new Float32Array(MOVE_VOCABULARY_SIZE), [])).toEqual([])
  })
})

describe('expectedScore', () => {
  it('counts a draw as half a point', () => {
    expect(expectedScore([0, 0, 0])).toBeCloseTo(0.5)
    expect(expectedScore([-100, -100, 0])).toBeCloseTo(1)
    expect(expectedScore([-100, 0, -100])).toBeCloseTo(0.5)
  })
})

/** Loads the network and returns a function that analyses one position. */
async function openSession() {
  const ort = await import('onnxruntime-web')
  ort.env.wasm.numThreads = 1
  const model = await ort.InferenceSession.create(readFileSync(MODEL), { graphOptimizationLevel: 'basic' })
  return async (fen: string, elo: number) => {
    const { tokens, legalMoves } = encodePosition(fen)
    const out = await model.run({
      tokens: new ort.Tensor('float32', tokens, [1, ...BOARD_SHAPE]),
      elo_self: new ort.Tensor('float32', Float32Array.of(elo), [1]),
      elo_oppo: new ort.Tensor('float32', Float32Array.of(elo), [1]),
    })
    const policy = out['logits_move']?.data as Float32Array
    const value = out['logits_value']?.data as Float32Array
    return { moves: decodePolicy(policy, legalMoves), score: expectedScore(value) }
  }
}

// Runs the real network when it has been fetched (`npm run data:maia`).
describe.skipIf(!existsSync(MODEL))('Maia-3 network', () => {
  it('plays recognisably human chess', { timeout: 60_000 }, async () => {
    const analyse = await openSession()
    const opening = await analyse(START, 1500)
    expect(['e2e4', 'd2d4']).toContain(opening.moves[0]?.uci)

    const reply = await analyse(AFTER_E4, 1500)
    expect(reply.moves[0]?.uci).toBe('e7e5')

    // Scholar's mate is on the board: every rating should see Qxf7#.
    const mateInOne = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
    const mate = await analyse(mateInOne, 1100)
    expect(mate.moves[0]?.uci).toBe('h5f7')
    expect(mate.score).toBeGreaterThan(0.7)
  })
})
