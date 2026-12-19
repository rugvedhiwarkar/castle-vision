import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INITIAL_FEN } from '@/lib/chess/position'
import type { EngineBuild } from './builds'
import { StockfishEngine, type EngineAnalysis, type UciWorker } from './StockfishEngine'

const BUILD: EngineBuild = {
  id: 'lite',
  scriptUrl: '/engines/sf.js',
  wasmUrl: '/engines/sf.wasm',
  wasmBytes: 100,
  fetchCommand: 'npm run data:stockfish',
}
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

type Message = string | { loaded: number; total: number }
type MessageListener = (event: MessageEvent<Message>) => void
type ErrorListener = (event: ErrorEvent) => void

/** Stands in for Stockfish.js: records commands and, unless told not to, answers the handshake. */
class FakeWorker implements UciWorker {
  readonly commands: string[] = []
  readonly #handshake: boolean
  readonly terminate = vi.fn<() => void>()
  #onMessage: MessageListener | null = null
  #onError: ErrorListener | null = null

  constructor(handshake: boolean) {
    this.#handshake = handshake
  }

  addEventListener(type: 'message' | 'error', listener: MessageListener | ErrorListener) {
    if (type === 'message') this.#onMessage = listener as MessageListener
    else this.#onError = listener as ErrorListener
  }

  postMessage(command: string) {
    this.commands.push(command)
    if (!this.#handshake) return
    if (command === 'uci') queueMicrotask(() => this.say('id name Stockfish 19', 'uciok'))
    if (command === 'isready') queueMicrotask(() => this.say('readyok'))
  }

  say(...lines: Message[]) {
    for (const data of lines) this.#onMessage?.({ data } as MessageEvent<Message>)
  }

  crash(message: string) {
    this.#onError?.({ message } as ErrorEvent)
  }

  /** Commands sent since the handshake. */
  get searchCommands() {
    return this.commands.filter((command) => command !== 'uci' && command !== 'isready')
  }
}

function setup({ handshake = true } = {}) {
  const workers: FakeWorker[] = []
  const engine = new StockfishEngine(BUILD, () => {
    const worker = new FakeWorker(handshake)
    workers.push(worker)
    return worker
  })
  return { engine, workers, worker: () => workers.at(-1) as FakeWorker }
}

/** Lets queued promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { headers: { 'content-type': 'application/wasm' } })),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('StockfishEngine', () => {
  it('reports download progress and becomes ready after the UCI handshake', async () => {
    const { engine, workers, worker } = setup()
    const loading = engine.load()
    expect(engine.load()).toBe(loading)
    expect(engine.getStatus()).toEqual({ phase: 'loading', loaded: 0, total: 100 })
    await settle()
    expect(workers).toHaveLength(1)
    await loading
    expect(worker().commands).toEqual(['uci', 'isready'])
    expect(engine.getStatus()).toEqual({ phase: 'ready' })
  })

  it('passes on download progress while loading', async () => {
    const { engine, worker } = setup({ handshake: false })
    const loading = engine.load()
    await vi.waitFor(() => expect(worker()).toBeDefined())
    worker().say({ loaded: 60, total: 100 })
    expect(engine.getStatus()).toEqual({ phase: 'loading', loaded: 60, total: 100 })
    worker().say('uciok')
    expect(worker().commands).toEqual(['uci', 'isready'])
    worker().say('readyok')
    await loading
    expect(engine.getStatus()).toEqual({ phase: 'ready' })
  })

  it('explains how to fetch the engine when its files are missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } })),
    )
    const { engine, workers } = setup()
    await expect(engine.load()).rejects.toThrow('npm run data:stockfish')
    expect(workers).toHaveLength(0)
    expect(engine.getStatus()).toMatchObject({ phase: 'error' })
  })

  it('still starts when the file check cannot reach the network', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('offline'))),
    )
    const { engine } = setup()
    await engine.load()
    expect(engine.getStatus()).toEqual({ phase: 'ready' })
  })

  it("analyses a position and reports scores from White's point of view", async () => {
    const { engine, worker } = setup()
    const updates: EngineAnalysis[] = []
    const result = engine.analyse(AFTER_E4, {
      limits: { depth: 12 },
      multiPv: 2,
      onUpdate: (analysis) => updates.push(analysis),
    })
    await vi.waitFor(() => expect(worker().searchCommands).toHaveLength(3))
    expect(worker().searchCommands).toEqual([
      'setoption name MultiPV value 2',
      `position fen ${AFTER_E4}`,
      'go depth 12',
    ])

    worker().say(
      'info depth 12 seldepth 15 multipv 1 score cp -30 nodes 5000 nps 250000 pv c7c5 g1f3',
      'info depth 12 seldepth 15 multipv 2 score cp -45 nodes 5000 nps 250000 pv e7e5',
      'info depth 12 currmove e7e6 currmovenumber 3',
      'bestmove c7c5 ponder g1f3',
    )
    const analysis = await result
    expect(updates).toHaveLength(2)
    expect(analysis).toEqual({
      fen: AFTER_E4,
      lines: [
        { rank: 1, depth: 12, score: { kind: 'cp', value: 30 }, pv: ['c7c5', 'g1f3'] },
        { rank: 2, depth: 12, score: { kind: 'cp', value: 45 }, pv: ['e7e5'] },
      ],
      depth: 12,
      nodes: 5000,
      nps: 250000,
      done: true,
      bestMove: 'c7c5',
    })
  })

  it('runs searches one after another and sets MultiPV only when it changes', async () => {
    const { engine, worker } = setup()
    const first = engine.analyse(INITIAL_FEN, { limits: { depth: 5 } })
    const second = engine.analyse(AFTER_E4, { limits: { movetime: 100 } })
    await vi.waitFor(() => expect(worker().searchCommands).toHaveLength(2))
    expect(worker().searchCommands).toEqual([`position fen ${INITIAL_FEN}`, 'go depth 5'])

    worker().say('info depth 5 score cp 20 pv e2e4', 'bestmove e2e4')
    await expect(first).resolves.toMatchObject({ bestMove: 'e2e4' })
    expect(worker().searchCommands.slice(2)).toEqual([`position fen ${AFTER_E4}`, 'go movetime 100'])

    worker().say('info depth 9 score mate 4 pv d8h4', 'bestmove d8h4')
    await expect(second).resolves.toMatchObject({
      lines: [{ score: { kind: 'mate', moves: 4, winner: 'black' } }],
    })
  })

  it('stops a cancelled search and ignores its late output', async () => {
    const { engine, worker } = setup()
    const controller = new AbortController()
    const updates: EngineAnalysis[] = []
    const cancelled = engine.analyse(INITIAL_FEN, {
      limits: { infinite: true },
      signal: controller.signal,
      onUpdate: (analysis) => updates.push(analysis),
    })
    const next = engine.analyse(AFTER_E4, { limits: { depth: 3 } })
    await vi.waitFor(() => expect(worker().searchCommands).toContain('go infinite'))

    controller.abort()
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' })
    expect(worker().searchCommands.at(-1)).toBe('stop')

    // Output still in flight for the stopped search must not reach anyone.
    worker().say('info depth 20 score cp 25 pv e2e4')
    expect(updates).toHaveLength(0)
    expect(worker().searchCommands).not.toContain(`position fen ${AFTER_E4}`)

    worker().say('bestmove e2e4')
    await vi.waitFor(() => expect(worker().searchCommands).toContain('go depth 3'))
    worker().say('info depth 3 score cp 30 pv c7c5', 'bestmove c7c5')
    await expect(next).resolves.toMatchObject({ bestMove: 'c7c5' })
  })

  it('drops a queued search that is cancelled before it starts', async () => {
    const { engine, worker } = setup()
    const controller = new AbortController()
    const running = engine.analyse(INITIAL_FEN, { limits: { depth: 5 } })
    const queued = engine.analyse(AFTER_E4, { limits: { depth: 5 }, signal: controller.signal })
    controller.abort()
    await expect(queued).rejects.toMatchObject({ name: 'AbortError' })

    await vi.waitFor(() => expect(worker().searchCommands).toContain('go depth 5'))
    worker().say('bestmove e2e4')
    await running
    await settle()
    expect(worker().searchCommands).not.toContain(`position fen ${AFTER_E4}`)
    expect(worker().searchCommands).not.toContain('stop')
  })

  it('rejects at once when the signal has already fired', async () => {
    const { engine, workers } = setup()
    await expect(
      engine.analyse(INITIAL_FEN, { limits: { depth: 5 }, signal: AbortSignal.abort() }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(workers).toHaveLength(0)
  })

  it('refuses invalid positions and limits before they reach Stockfish', async () => {
    const { engine, workers } = setup()
    await expect(engine.analyse('not a fen', { limits: { depth: 5 } })).rejects.toThrow('Invalid FEN')
    await expect(engine.analyse(INITIAL_FEN, { limits: {} })).rejects.toThrow(RangeError)
    expect(workers).toHaveLength(0)
  })

  it('reports a position without legal moves', async () => {
    const { engine, worker } = setup()
    const mated = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'
    const result = engine.analyse(mated, { limits: { depth: 10 } })
    await vi.waitFor(() => expect(worker().searchCommands).toContain('go depth 10'))
    worker().say('info depth 0 score mate 0', 'bestmove (none)')
    await expect(result).resolves.toMatchObject({
      bestMove: null,
      lines: [{ score: { kind: 'mate', moves: 0, winner: 'black' }, pv: [] }],
    })
  })

  it('fails pending searches when the worker crashes, and can start again', async () => {
    const { engine, workers, worker } = setup()
    const result = engine.analyse(INITIAL_FEN, { limits: { depth: 5 } })
    await vi.waitFor(() => expect(worker().searchCommands).toContain('go depth 5'))
    worker().crash('RuntimeError: unreachable')
    await expect(result).rejects.toThrow('unreachable')
    expect(worker().terminate).toHaveBeenCalled()
    expect(engine.getStatus()).toEqual({ phase: 'error', message: 'RuntimeError: unreachable' })

    const retry = engine.analyse(INITIAL_FEN, { limits: { depth: 5 } })
    await vi.waitFor(() => expect(workers).toHaveLength(2))
    await vi.waitFor(() => expect(worker().searchCommands).toContain('go depth 5'))
    worker().say('bestmove e2e4')
    await expect(retry).resolves.toMatchObject({ bestMove: 'e2e4' })
  })

  it('fails pending searches on dispose', async () => {
    const { engine, worker } = setup()
    const result = engine.analyse(INITIAL_FEN, { limits: { depth: 5 } })
    await vi.waitFor(() => expect(worker().searchCommands).toContain('go depth 5'))
    engine.dispose()
    await expect(result).rejects.toThrow('stopped')
    expect(engine.getStatus()).toEqual({ phase: 'idle' })
  })
})
