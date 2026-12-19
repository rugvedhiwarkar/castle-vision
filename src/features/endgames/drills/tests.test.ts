import { describe, expect, it } from 'vitest'
import { seededRng } from '@/lib/random'
import { ENDINGS } from '../catalogue'
import { recordTest, testQueue } from './tests'

const [a, b, c] = ENDINGS
const three = [a, b, c].filter((ending) => ending !== undefined)

describe('testQueue', () => {
  it('spreads the positions evenly over the endings', () => {
    const queue = testQueue(three, 12, seededRng(1))
    expect(queue).toHaveLength(12)
    for (const ending of three) expect(queue.filter((item) => item === ending)).toHaveLength(4)
  })

  it('never sets the same ending twice in a row while others are left', () => {
    for (let seed = 0; seed < 50; seed++) {
      const queue = testQueue(three, 11, seededRng(seed))
      const repeats = queue.filter((ending, i) => i > 0 && ending === queue[i - 1])
      expect(repeats).toEqual([])
    }
  })

  it('handles a single ending and an empty test', () => {
    expect(testQueue(three.slice(0, 1), 3, seededRng(2))).toEqual([a, a, a])
    expect(testQueue([], 5, seededRng(2))).toEqual([])
  })
})

describe('recordTest', () => {
  it('keeps the best and the last score', () => {
    const first = recordTest({}, 'course/test', 8, 12)
    const second = recordTest(first, 'course/test', 6, 12)
    expect(second['course/test']).toEqual({ best: 8, last: 6, total: 12, attempts: 2 })
  })
})
