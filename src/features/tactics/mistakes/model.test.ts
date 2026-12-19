import { describe, expect, it } from 'vitest'
import { collectMisses, pendingMistakes } from './model'

const rounds = [
  { puzzleId: 'a', at: 10, solved: false },
  { puzzleId: 'b', at: 20, solved: true },
  { puzzleId: 'c', at: 30, solved: false },
]
const runs = [{ at: 40, missed: ['d', 'a'] }]

describe('blunder puzzles', () => {
  it('collects misses from puzzles and storm runs', () => {
    const misses = collectMisses(rounds, runs)
    expect(misses.map((miss) => `${miss.puzzleId}:${miss.source}`)).toEqual([
      'a:puzzles',
      'c:puzzles',
      'd:storm',
      'a:storm',
    ])
  })

  it('queues missed puzzles, longest-waiting first', () => {
    const pending = pendingMistakes(collectMisses(rounds, runs), [])
    expect(pending.map((mistake) => mistake.puzzleId)).toEqual(['c', 'a', 'd'])
    expect(pending.find((mistake) => mistake.puzzleId === 'a')).toMatchObject({
      misses: 2,
      sources: ['puzzles', 'storm'],
    })
  })

  it('clears a puzzle solved in review, and brings it back if missed again', () => {
    const misses = collectMisses(rounds, [])
    expect(pendingMistakes(misses, [{ puzzleId: 'a', at: 50, solved: true }]).map((m) => m.puzzleId)).toEqual(
      ['c'],
    )

    const missedAgain = collectMisses([{ puzzleId: 'a', at: 60, solved: false }, ...rounds], [])
    expect(
      pendingMistakes(missedAgain, [{ puzzleId: 'a', at: 50, solved: true }]).map((m) => m.puzzleId),
    ).toContain('a')
  })

  it('sends a failed review to the back of the queue', () => {
    const pending = pendingMistakes(collectMisses(rounds, []), [{ puzzleId: 'a', at: 70, solved: false }])
    expect(pending.map((mistake) => mistake.puzzleId)).toEqual(['c', 'a'])
    expect(pending[1]?.misses).toBe(2)
  })
})

describe('mistakes from games', () => {
  it('counts each puzzle made from a game as missed when it was made', () => {
    const misses = collectMisses([], [], [{ id: 'game:g:5', createdAt: 30 }])
    expect(misses).toEqual([{ puzzleId: 'game:g:5', at: 30, source: 'games' }])
    expect(pendingMistakes(misses, [{ puzzleId: 'game:g:5', at: 40, solved: true }])).toEqual([])
  })
})
