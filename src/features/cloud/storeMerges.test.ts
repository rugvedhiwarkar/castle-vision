import { describe, expect, it } from 'vitest'
import { ratePuzzleAttempt, type Glicko } from '@/features/tactics/trainer/glicko'
import type { Round } from '@/features/tactics/trainer/persistence'
import type { Memory } from '@/features/openings/srs'
import { ENTRIES_PART } from '@/lib/storage/storageEvents'
import { MERGING_STORES, storeMerge } from './storeMerges'

/** A stored text, as a store writes it. */
const stored = (data: unknown, v = 1) => JSON.stringify({ v, data })
const read = (text: string | undefined) => (text === undefined ? undefined : JSON.parse(text).data)

/** Runs the store's own merge on stored texts and returns the merged data. */
function merge(key: string, versions: { base?: unknown; local: unknown; remote: unknown }, v = 1) {
  const run = storeMerge(ENTRIES_PART, key)
  if (!run) throw new Error(`${key} has no merge`)
  return read(
    run({
      base: versions.base === undefined ? undefined : stored(versions.base, v),
      local: stored(versions.local, v),
      remote: stored(versions.remote, v),
    }),
  )
}

const memory = (lastReviewAt: number, reps = 1): Memory => ({
  phase: 'review',
  dueAt: lastReviewAt + 1000,
  lastReviewAt,
  introducedAt: 0,
  stability: 1,
  stabilityFast: 1,
  difficulty: 5,
  scheduledDays: 1,
  learningStep: 0,
  reps,
  lapses: 0,
})

const round = (puzzleId: string, at: number, solved = true): Round => ({
  puzzleId,
  at,
  solved,
  puzzleRating: 1500,
  rating: 1500,
  ms: 1000,
})

const results = (played: number, lastPlayed: number) => ({ played, solved: played, clean: 0, lastPlayed })

const progress = (glicko: Glicko, history: Round[]) => ({ glicko, history })
const woodpeckerSet = (attempts: number) => ({
  id: 's',
  name: 'Set',
  source: 'pool',
  createdAt: 1,
  ratingRange: [1000, 1400],
  themes: [],
  schedule: null,
  targetCycles: 3,
  puzzleIds: ['p1', 'p2', 'p3'],
  cycles: [
    {
      startedAt: 1,
      completedAt: null,
      attempts: Array.from({ length: attempts }, () => ({ solved: true, ms: 1, at: 2 })),
    },
  ],
})
const testResult = (best: number, last: number, attempts: number) => ({ best, last, total: 10, attempts })
const answer = (question: string, at: number) => ({ fen: 'f', question, answer: 'a', model: null, at })

describe('store merges', () => {
  it('belong to the daily stores, each once, and only to key/value entries', () => {
    const names = MERGING_STORES.map((store) => store.name)
    expect(new Set(names).size).toBe(names.length)
    expect(MERGING_STORES.every((store) => store.merge !== undefined)).toBe(true)
    expect(names).toEqual(
      expect.arrayContaining(['openings.memory', 'endgames.cards', 'tactics.trainer.progress']),
    )
    expect(storeMerge(ENTRIES_PART, 'preferences')).toBeUndefined()
    expect(storeMerge('games', 'openings.memory')).toBeUndefined()
  })

  it('keeps each card’s later review, and cards reviewed on one device only', () => {
    const merged = merge('openings.memory', {
      base: { a: memory(1), b: memory(1) },
      local: { a: memory(5, 2), b: memory(1), here: memory(4) },
      remote: { a: memory(3, 2), b: memory(6, 2) },
    })
    expect(merged).toEqual({ a: memory(5, 2), b: memory(6, 2), here: memory(4) })
    expect(merge('middlegame.cards', { local: { x: memory(2) }, remote: { x: memory(9) } })).toEqual({
      x: memory(9),
    })
  })

  it('adds up play-outs since the last sync, and never counts twice without one', () => {
    const versions = {
      local: { mate: results(5, 20) },
      remote: { mate: results(4, 30), new: results(1, 30) },
    }
    expect(merge('endgames.results', { ...versions, base: { mate: results(3, 10) } })).toEqual({
      mate: results(6, 30),
      new: results(1, 30),
    })
    expect(merge('principles.results', versions)).toEqual({ mate: results(5, 30), new: results(1, 30) })
    expect(
      merge('endgames.results', { base: {}, local: { m: results(2, 5) }, remote: { m: results(1, 6) } }),
    ).toEqual({ m: results(3, 6) })
  })

  it('keeps every puzzle solved on either device, and rates the other device’s on top', () => {
    const start: Glicko = { rating: 1500, deviation: 100, volatility: 0.06 }
    const shared = round('shared', 10)
    const laptopGlicko = ratePuzzleAttempt(start, 1500, true)
    const phoneGlicko = ratePuzzleAttempt(start, 1500, false)
    const versions = {
      base: progress(start, [shared]),
      local: progress(laptopGlicko, [round('laptop', 20), shared]),
      remote: progress(phoneGlicko, [round('phone', 30, false), shared]),
    }
    const merged = merge('tactics.trainer.progress', versions)
    expect(merged.history.map((r: Round) => r.puzzleId)).toEqual(['phone', 'laptop', 'shared'])
    expect(merged.glicko).toEqual(ratePuzzleAttempt(phoneGlicko, 1500, true))

    const { base: _, ...apart } = versions
    expect(merge('tactics.trainer.progress', apart).glicko).toEqual(phoneGlicko)
    // A new device's first puzzle, however recent, leaves an established rating alone, whichever side has it.
    const established = progress({ ...start, rating: 1900 }, [round('b', 6), round('a', 5)])
    const newcomer = progress(laptopGlicko, [round('first', 99)])
    for (const sides of [
      { local: newcomer, remote: established },
      { local: established, remote: newcomer },
    ])
      expect(merge('tactics.trainer.progress', sides).glicko.rating).toBe(1900)
    const levelSet = { ...versions, local: progress({ ...start, rating: 1800 }, [shared]) }
    expect(merge('tactics.trainer.progress', levelSet).glicko).toEqual(phoneGlicko)
  })

  it('keeps the tests taken on either device, with the best score', () => {
    const versions = {
      local: { 'c/mates': testResult(8, 8, 1), 'c/pawns': testResult(5, 5, 1) },
      remote: { 'c/mates': testResult(9, 7, 3) },
    }
    expect(merge('endgames.tests', versions)).toEqual({
      'c/mates': testResult(9, 7, 3),
      'c/pawns': testResult(5, 5, 1),
    })
    expect(merge('endgames.tests', { ...versions, base: {} })['c/mates']).toEqual(testResult(9, 7, 4))
  })

  it('treats a welcome finished on either device as finished', () => {
    const pending = { status: 'pending', at: null, levelCardDismissed: true }
    const finished = { status: 'finished', at: 5, levelCardDismissed: false }
    expect(merge('onboarding', { local: pending, remote: finished })).toEqual({
      ...finished,
      levelCardDismissed: true,
    })
  })

  it('keeps the further progress of a Woodpecker set worked on both devices', () => {
    const merged = merge(
      'tactics.woodpecker.sets',
      { base: [woodpeckerSet(0)], local: [woodpeckerSet(1)], remote: [woodpeckerSet(2)] },
      2,
    )
    expect(merged.map((s: ReturnType<typeof woodpeckerSet>) => s.cycles[0]?.attempts.length)).toEqual([2])
  })

  it('keeps questions asked on both devices, in the order they were asked', () => {
    const merged = merge('coach.answers', {
      base: { g: [answer('one', 1)] },
      local: { g: [answer('one', 1), answer('here', 3)] },
      remote: { g: [answer('one', 1), answer('there', 2)] },
    })
    expect(merged.g.map((entry: { question: string }) => entry.question)).toEqual(['one', 'there', 'here'])
  })

  it('leaves versions it cannot read to the later-wins rule', () => {
    const run = storeMerge(ENTRIES_PART, 'openings.memory')
    expect(run?.({ base: undefined, local: 'not json', remote: stored({}) })).toBeUndefined()
    expect(run?.({ base: undefined, local: stored({ a: 'bad' }), remote: stored({}) })).toBeUndefined()
  })
})
