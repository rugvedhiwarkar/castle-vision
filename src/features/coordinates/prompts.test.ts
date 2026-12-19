import { describe, expect, it } from 'vitest'
import { SQUARES } from '@/lib/chess/square'
import { seededRng } from '@/lib/random'
import { choiceOptions, nextPrompt, type PromptRequest } from './prompts'

const request = (overrides: Partial<PromptRequest> = {}): PromptRequest => ({
  mode: 'find',
  focus: 'all',
  orientation: 'white',
  step: null,
  positions: null,
  records: {},
  attempts: [],
  current: null,
  rng: seededRng(1),
  ...overrides,
})

describe('choiceOptions', () => {
  it('offers the target and three other squares for every square', () => {
    const rng = seededRng(5)
    for (const target of SQUARES) {
      const options = choiceOptions(target, rng)
      expect(options).toHaveLength(4)
      expect(new Set(options).size).toBe(4)
      expect(options).toContain(target)
    }
  })

  it('always includes a square seen from the other side of the board', () => {
    const mirrors = new Set(['h1', 'a8', 'h8'])
    const rng = seededRng(9)
    for (let run = 0; run < 50; run += 1) {
      expect(choiceOptions('a1', rng).some((square) => mirrors.has(square))).toBe(true)
    }
  })

  it('moves the right answer around', () => {
    const rng = seededRng(2)
    const positions = new Set(Array.from({ length: 40 }, () => choiceOptions('e4', rng).indexOf('e4')))
    expect(positions.size).toBe(4)
  })
})

describe('nextPrompt', () => {
  it('never repeats the current square', () => {
    const rng = seededRng(4)
    for (let run = 0; run < 200; run += 1) {
      expect(nextPrompt(request({ current: 'e4', rng })).target).not.toBe('e4')
    }
  })

  it('only prepares choices for the choice drill', () => {
    expect(nextPrompt(request({ mode: 'hear' })).choices).toEqual([])
    const { target, choices } = nextPrompt(request({ mode: 'choice' }))
    expect(choices).toContain(target)
  })

  it('only builds a position for the moves drill, and for the chosen square and side', () => {
    expect(nextPrompt(request()).move).toBeNull()
    const { target, move } = nextPrompt(request({ mode: 'move', orientation: 'black' }))
    expect(move?.to).toBe(target)
    expect(move?.fen.split(' ')[1]).toBe('b')
  })

  it('keeps a path step to its own squares', () => {
    const rng = seededRng(8)
    for (let run = 0; run < 100; run += 1) {
      const { target, ask } = nextPrompt(request({ step: 'a1-d4', rng }))
      expect(ask).toBe('square')
      expect(target).toMatch(/^[a-d][1-4]$/)
    }
  })

  it('never asks the same file twice running', () => {
    const rng = seededRng(9)
    for (let run = 0; run < 100; run += 1) {
      const { target, ask } = nextPrompt(request({ step: 'files', current: 'e4', rng }))
      expect(ask).toBe('file')
      expect(target.charAt(0)).not.toBe('e')
    }
  })

  it('asks for the notation of the shown move in the write drill', () => {
    const { move, quiz } = nextPrompt(request({ mode: 'write' }))
    expect(quiz?.answer).toBe(move?.san)
  })

  it('only writes a question for the blind drill', () => {
    expect(nextPrompt(request({ mode: 'move' })).quiz).toBeNull()
    expect(nextPrompt(request({ mode: 'blind' })).quiz?.options.length).toBeGreaterThan(1)
  })

  it('leaves recently asked squares alone in a weak-squares round', () => {
    const attempts = [{ square: 'e4', ms: 900, correct: false }] as const
    const rng = seededRng(6)
    for (let run = 0; run < 200; run += 1) {
      const { target } = nextPrompt(request({ focus: 'weak', attempts, current: 'd5', rng }))
      expect(['e4', 'd5']).not.toContain(target)
    }
  })
})
