import { describe, expect, it } from 'vitest'
import { inSequence } from './sequence'

describe('inSequence', () => {
  it('runs tasks one after another, in order', async () => {
    const log: string[] = []
    let running = 0
    await inSequence([30, 10, 20], async (ms) => {
      running += 1
      expect(running).toBe(1)
      log.push(`start ${ms}`)
      await new Promise((resolve) => setTimeout(resolve, ms))
      log.push(`end ${ms}`)
      running -= 1
    })
    expect(log).toEqual(['start 30', 'end 30', 'start 10', 'end 10', 'start 20', 'end 20'])
  })

  it('stops at the first failure', async () => {
    const seen: number[] = []
    await expect(
      inSequence([1, 2, 3], async (n) => {
        seen.push(n)
        if (n === 2) throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
    expect(seen).toEqual([1, 2])
  })
})
