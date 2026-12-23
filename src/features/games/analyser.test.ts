import { describe, expect, it, vi } from 'vitest'
import type { AnalyseOptions, EngineAnalysis } from '@/features/analysis/engine'
import { INITIAL_FEN } from '@/lib/chess/position'
import { createRecordStore, memoryBackend } from '@/lib/storage/recordStore'
import {
  GameAnalyser,
  nextGameToAnalyse,
  toPositionEval,
  withPositionEval,
  type AnalysingEngine,
} from './analyser'
import { gameSchema, type Game, type PositionEval } from './model'
import { ownPuzzleSchema } from './puzzles/model'

const game = (id: string, playedAt: number, moves = ['e2e4', 'e7e5']): Game => ({
  id,
  source: 'pgn',
  url: null,
  white: { name: 'w', rating: null },
  black: { name: 'b', rating: null },
  playerColor: 'white',
  result: '*',
  termination: null,
  timeClass: 'blitz',
  timeControl: null,
  playedAt,
  importedAt: 0,
  startFen: INITIAL_FEN,
  moves,
  sans: moves.map(() => '?'),
  clocks: moves.map(() => null),
  analysis: null,
  puzzlesFoundAt: null,
  analysisWanted: true,
})

const result = (fen: string, value: number): EngineAnalysis => ({
  fen,
  lines: [{ rank: 1, depth: 14, score: { kind: 'cp', value }, pv: ['g1f3', 'b8c6'] }],
  depth: 14,
  nodes: 1000,
  nps: 100_000,
  done: true,
  bestMove: 'g1f3',
})

/** Answers each search at once with a score that counts the searches. */
class FakeEngine implements AnalysingEngine {
  readonly searches: { fen: string; options: AnalyseOptions }[] = []
  async analyse(fen: string, options: AnalyseOptions) {
    this.searches.push({ fen, options })
    return result(fen, this.searches.length)
  }
}

function setup(games: Game[], { paused = false, restRatio = 0, watched = [] as readonly string[] } = {}) {
  const store = createRecordStore({
    name: 'games-test',
    cloud: true,
    version: 1,
    schema: gameSchema,
    id: (g) => g.id,
    backend: () => backend,
  })
  const backend = memoryBackend(games.map((g) => [g.id, { v: 1, data: g }] as const))
  const engine = new FakeEngine()
  let isPaused = paused
  const pauseListeners = new Set<() => void>()
  const rests: number[] = []
  const puzzles = createRecordStore({
    name: 'puzzles-test',
    cloud: true,
    version: 1,
    schema: ownPuzzleSchema,
    id: (p) => p.id,
    backend: () => puzzleBackend,
  })
  const puzzleBackend = memoryBackend()
  const analyser = new GameAnalyser({
    store,
    puzzles,
    engine: () => ({ engine, build: 'lite' }),
    isPaused: () => isPaused,
    subscribePause: (listener) => {
      pauseListeners.add(listener)
      return () => pauseListeners.delete(listener)
    },
    now: () => 99,
    movetimeMs: 1000,
    puzzleMovetimeMs: 1500,
    restRatio,
    isWatched: (gameId) => watched.includes(gameId),
    sleep: async (ms) => {
      rests.push(ms)
    },
  })
  const setPaused = (value: boolean) => {
    isPaused = value
    pauseListeners.forEach((listener) => listener())
  }
  return { store, puzzles, engine, analyser, setPaused, rests }
}

describe('nextGameToAnalyse', () => {
  it('picks the most recently played game that is not analysed', () => {
    const done = withPositionEval(
      withPositionEval(
        withPositionEval(game('done', 3), 0, toPositionEval(result('', 0)), {
          build: 'lite',
          movetimeMs: 1,
          now: 1,
        }),
        1,
        toPositionEval(result('', 0)),
        { build: 'lite', movetimeMs: 1, now: 1 },
      ),
      2,
      toPositionEval(result('', 0)),
      { build: 'lite', movetimeMs: 1, now: 1 },
    )
    expect(nextGameToAnalyse([game('old', 1), done, game('new', 2)])?.id).toBe('new')
    expect(nextGameToAnalyse([done])).toBeUndefined()
  })
})

describe('withPositionEval', () => {
  it('starts the analysis, fills a position and completes it when every position is known', () => {
    const context = { build: 'lite', movetimeMs: 1000, now: 7 } as const
    const evaluation = toPositionEval(result('', 20))
    const first = withPositionEval(game('g', 0, ['e2e4']), 1, evaluation, context)
    expect(first.analysis).toEqual({
      build: 'lite',
      movetimeMs: 1000,
      positions: [null, evaluation],
      completedAt: null,
    })
    expect(withPositionEval(first, 0, evaluation, context).analysis?.completedAt).toBe(7)
  })
})

describe('toPositionEval', () => {
  it('keeps the best line, and scores a finished game from Stockfish’s empty answer', () => {
    expect(toPositionEval(result('', 25))).toEqual({
      score: { kind: 'cp', value: 25 },
      pv: ['g1f3', 'b8c6'],
      depth: 14,
      second: null,
    })
    expect(
      toPositionEval({
        ...result('', 25),
        lines: [
          { rank: 1, depth: 14, score: { kind: 'cp', value: 25 }, pv: ['g1f3'] },
          { rank: 2, depth: 14, score: { kind: 'cp', value: -40 }, pv: ['d2d4', 'd7d5'] },
        ],
      }).second,
    ).toEqual({ move: 'd2d4', score: { kind: 'cp', value: -40 } })
    expect(toPositionEval({ ...result('', 0), lines: [] })).toEqual({
      score: { kind: 'cp', value: 0 },
      pv: [],
      depth: 0,
      second: null,
    })
  })
})

describe('GameAnalyser', () => {
  it('analyses every position of every game, newest first, then rests', async () => {
    const { store, engine, analyser } = setup([game('old', 1, ['e2e4']), game('new', 2, ['d2d4'])])
    analyser.start()
    await vi.waitFor(() => expect(analyser.getStatus()).toEqual({ phase: 'idle' }), { timeout: 2000 })
    await vi.waitFor(() =>
      expect(store.get().records.every((g) => g.analysis?.completedAt === 99)).toBe(true),
    )
    expect(engine.searches.map((search) => search.fen.split(' ')[0])).toEqual([
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR',
      'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR',
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR',
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR',
    ])
    expect(engine.searches[0]?.options).toMatchObject({ limits: { movetime: 1000 }, multiPv: 2 })
    analyser.stop()
  })

  it('rests after each position when asked, for its share of the search time', async () => {
    const { store, rests, analyser } = setup([game('g', 1, ['e2e4'])], { restRatio: 0.5 })
    analyser.start()
    await vi.waitFor(() => expect(store.find('g')?.analysis?.completedAt).toBe(99))
    expect(rests).toEqual([500, 500])
    analyser.stop()
  })

  it('does not rest for a game the player is waiting for', async () => {
    const { store, rests, analyser } = setup([game('g', 1, ['e2e4'])], { restRatio: 1, watched: ['g'] })
    analyser.start()
    await vi.waitFor(() => expect(store.find('g')?.analysis?.completedAt).toBe(99))
    expect(rests).toEqual([])
    analyser.stop()
  })

  it('never rests by default', async () => {
    const { store, rests, analyser } = setup([game('g', 1, ['e2e4'])])
    analyser.start()
    await vi.waitFor(() => expect(store.find('g')?.analysis?.completedAt).toBe(99))
    expect(rests).toEqual([])
    analyser.stop()
  })

  it('picks up games added while it rests', async () => {
    const { store, analyser } = setup([])
    analyser.start()
    await vi.waitFor(() => expect(analyser.getStatus()).toEqual({ phase: 'idle' }))
    await store.put([game('late', 5, ['e2e4'])])
    await vi.waitFor(() => expect(store.find('late')?.analysis?.completedAt).toBe(99))
    analyser.stop()
  })

  it('waits while the live engine is in use', async () => {
    const { engine, analyser, setPaused } = setup([game('g', 1, ['e2e4'])], { paused: true })
    analyser.start()
    await vi.waitFor(() => expect(analyser.getStatus()).toEqual({ phase: 'paused' }))
    expect(engine.searches).toHaveLength(0)
    setPaused(false)
    await vi.waitFor(() => expect(engine.searches).toHaveLength(2))
    analyser.stop()
  })

  it('reports an engine failure and can be started again', async () => {
    const { store, engine, analyser } = setup([game('g', 1, ['e2e4'])])
    const analyse = vi.spyOn(engine, 'analyse').mockRejectedValueOnce(new Error('engine files are missing'))
    analyser.start()
    await vi.waitFor(() =>
      expect(analyser.getStatus()).toEqual({ phase: 'error', message: 'engine files are missing' }),
    )
    analyse.mockRestore()
    analyser.start()
    await vi.waitFor(() => expect(store.find('g')?.analysis?.completedAt).toBe(99))
    analyser.stop()
  })
})

const cp = (value: number) => ({ kind: 'cp', value }) as const
const at = (score: PositionEval['score'], pv: string[]): PositionEval => ({ score, pv, depth: 18 })

/** 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6?? 4. Qxf7#, fully analysed, played by the owner as Black. */
const scholar = (): Game => ({
  ...game('scholar', 3, ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']),
  playerColor: 'black',
  sans: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'],
  analysis: {
    build: 'lite',
    movetimeMs: 1000,
    completedAt: 1,
    positions: [
      at(cp(30), ['e2e4']),
      at(cp(35), ['e7e5']),
      at(cp(30), ['g1f3']),
      at(cp(0), ['b8c6']),
      at(cp(10), ['f1c4']),
      at(cp(30), ['g7g6']),
      at({ kind: 'mate', moves: 1, winner: 'white' }, ['h5f7']),
      at({ kind: 'mate', moves: 0, winner: 'white' }, []),
    ],
  },
})

describe('GameAnalyser puzzles', () => {
  it('turns an analysed game’s blunder into a stored puzzle, once', async () => {
    const { store, puzzles, analyser } = setup([scholar()])
    // The two best moves after 3. Bc4: only 3... g6 holds; then nothing is forced.
    const answers: EngineAnalysis['lines'][] = [
      [
        { rank: 1, depth: 16, score: { kind: 'cp', value: 30 }, pv: ['g7g6', 'h5f3'] },
        { rank: 2, depth: 16, score: { kind: 'mate', moves: 1, winner: 'white' }, pv: ['g8f6', 'h5f7'] },
      ],
      [
        { rank: 1, depth: 16, score: { kind: 'cp', value: 25 }, pv: ['g8f6'] },
        { rank: 2, depth: 16, score: { kind: 'cp', value: 35 }, pv: ['g8h6'] },
      ],
    ]
    const analyse = vi.fn<AnalysingEngine['analyse']>(async (fen) => ({
      ...result(fen, 0),
      lines: answers.shift() ?? [],
    }))
    const scripted = new GameAnalyser({
      store,
      puzzles,
      engine: () => ({ engine: { analyse }, build: 'lite' }),
      isPaused: () => false,
      subscribePause: () => () => {},
      now: () => 99,
    })
    analyser.stop()
    scripted.start()
    await vi.waitFor(() => expect(store.find('scholar')?.puzzlesFoundAt).toBe(99))
    await puzzles.load()
    expect(puzzles.get().records).toEqual([
      expect.objectContaining({ id: 'game:scholar:5', kind: 'mistake', moves: ['f1c4', 'g7g6'] }),
    ])
    expect(analyse).toHaveBeenCalledTimes(2)
    expect(analyse.mock.calls[0]?.[1]).toMatchObject({ multiPv: 2, limits: { movetime: 1500 } })
    scripted.stop()
  })
})

describe('games imported for later', () => {
  it('are left alone until they are queued', () => {
    const later = { ...game('later', 9), analysisWanted: false }
    expect(nextGameToAnalyse([later, game('queued', 1)])?.id).toBe('queued')
    expect(nextGameToAnalyse([later])).toBeUndefined()
  })
})
