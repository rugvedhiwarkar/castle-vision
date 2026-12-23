import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usageStore } from './persistence'
import { countUsage, sendUsage } from './usage'

const answering = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => Response.json(body, { status }))

const waiting = () => Object.values(usageStore.get().days)

describe('sendUsage', () => {
  beforeEach(() => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
      removeItem: (key: string) => kept.delete(key),
    })
    vi.stubGlobal('navigator', { onLine: true })
    usageStore.reset()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('lets go of the counts before the answer, so a closed page never sends them twice', async () => {
    countUsage('puzzle-solved', '')
    const fetch = answering({ ok: true })
    const first = sendUsage(fetch)
    expect(waiting()).toEqual([])
    await Promise.all([first, sendUsage(fetch)])
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(waiting()).toEqual([])
  })

  it('keeps the counts when the server does not take them, or cannot be reached', async () => {
    countUsage('puzzle-solved', '')
    await sendUsage(answering({ error: 'down' }, 503))
    await sendUsage(async () => {
      countUsage('puzzle-solved', '')
      throw new TypeError('Failed to fetch')
    })
    expect(waiting()).toEqual([{ 'puzzle-solved|': 2 }])
  })

  it('waits while offline', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    countUsage('puzzle-solved', '')
    const fetch = answering({ ok: true })
    await sendUsage(fetch)
    expect(fetch).not.toHaveBeenCalled()
    expect(waiting()).toEqual([{ 'puzzle-solved|': 1 }])
  })
})
