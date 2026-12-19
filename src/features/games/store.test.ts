import { describe, expect, it } from 'vitest'
import type { Game, ImportedGame, PositionEval } from './model'
import { needsReanalysis, newGames } from './store'

const imported = (id: string): ImportedGame => ({
  id,
  source: 'pgn',
  url: null,
  white: { name: 'a', rating: null },
  black: { name: 'b', rating: null },
  playerColor: null,
  result: '*',
  termination: null,
  timeClass: 'unknown',
  timeControl: null,
  playedAt: 0,
  startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  moves: ['e2e4'],
  sans: ['e4'],
  clocks: [null],
})

describe('newGames', () => {
  it('keeps only games not stored yet, once each, stamped and unanalysed', () => {
    const result = newGames([imported('a'), imported('b'), imported('b')], (id) => id === 'a', 42, true)
    expect(result).toEqual([
      { ...imported('b'), importedAt: 42, analysis: null, puzzlesFoundAt: null, analysisWanted: true },
    ])
  })

  it('marks games imported for later as not queued for analysis', () => {
    expect(newGames([imported('c')], () => false, 1, false)[0]?.analysisWanted).toBe(false)
  })
})

const analysed = (second?: PositionEval['second']): Pick<Game, 'analysis'> => ({
  analysis: {
    build: 'lite',
    movetimeMs: 1000,
    completedAt: 1,
    positions: [
      { score: { kind: 'cp', value: 0 }, pv: [], depth: 10, ...(second === undefined ? {} : { second }) },
      null,
    ],
  },
})

describe('needsReanalysis', () => {
  it('asks again only for analysis made before the second-best move was kept', () => {
    expect(needsReanalysis(analysed())).toBe(true)
    expect(needsReanalysis(analysed(null))).toBe(false)
    expect(needsReanalysis({ analysis: null })).toBe(false)
  })
})
