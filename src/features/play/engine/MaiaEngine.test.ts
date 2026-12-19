import { describe, expect, it, vi } from 'vitest'
import { moveIndex, MOVE_VOCABULARY_SIZE } from './maia3'
import { MaiaEngine, type EngineWorker } from './MaiaEngine'
import type { WorkerRequest, WorkerResponse } from './protocol'

const SOURCE = { url: '/models/test.onnx', bytes: 100, sha256: 'abc', cacheName: 'test' }
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

type MessageListener = (event: MessageEvent<WorkerResponse>) => void

class FakeWorker implements EngineWorker {
  readonly requests: WorkerRequest[] = []
  #onMessage: MessageListener | null = null
  readonly terminate = vi.fn<() => void>()

  addEventListener(type: 'message' | 'error', listener: MessageListener | ((event: ErrorEvent) => void)) {
    if (type === 'message') this.#onMessage = listener as MessageListener
  }

  postMessage(message: WorkerRequest) {
    this.requests.push(message)
  }

  reply(data: WorkerResponse) {
    this.#onMessage?.({ data } as MessageEvent<WorkerResponse>)
  }
}

function setup() {
  const workers: FakeWorker[] = []
  const engine = new MaiaEngine(SOURCE, () => {
    const worker = new FakeWorker()
    workers.push(worker)
    return worker
  })
  return { engine, workers, worker: () => workers.at(-1) as FakeWorker }
}

describe('MaiaEngine', () => {
  it('reports download progress and becomes ready', async () => {
    const { engine, workers, worker } = setup()
    const seen: string[] = []
    engine.subscribe(() => seen.push(engine.getStatus().phase))

    const loading = engine.load()
    expect(engine.load()).toBe(loading)
    expect(workers).toHaveLength(1)
    expect(worker().requests[0]).toEqual({ type: 'load', source: SOURCE })

    worker().reply({ type: 'progress', loaded: 50, total: 100 })
    expect(engine.getStatus()).toEqual({ phase: 'loading', loaded: 50, total: 100 })
    worker().reply({ type: 'ready', fromCache: false })
    await loading
    expect(engine.getStatus()).toEqual({ phase: 'ready' })
    expect(seen).toEqual(['loading', 'loading', 'ready'])
  })

  it('decodes the policy for the position it was asked about', async () => {
    const { engine, worker } = setup()
    const loading = engine.load()
    worker().reply({ type: 'ready', fromCache: true })
    await loading

    const analysis = engine.analyse(START, { self: 1500, opponent: 1200 })
    await Promise.resolve()
    const request = worker().requests[1]
    if (request?.type !== 'infer') throw new Error('expected an inference request')
    expect(request).toMatchObject({ eloSelf: Float32Array.of(1500), eloOppo: Float32Array.of(1200) })

    const policy = new Float32Array(MOVE_VOCABULARY_SIZE)
    policy[moveIndex('d2d4')] = 5
    worker().reply({ type: 'result', id: request.id, policy, value: Float32Array.of(0, 0, 0) })
    const result = await analysis
    expect(result.moves[0]?.uci).toBe('d2d4')
    expect(result.moves).toHaveLength(20)
    expect(result.expectedScore).toBeCloseTo(0.5)
  })

  it('answers one position at several ratings from one batched run', async () => {
    const { engine, worker } = setup()
    const loading = engine.load()
    worker().reply({ type: 'ready', fromCache: true })
    await loading

    const analyses = engine.analyseAt(START, [
      { self: 800, opponent: 800 },
      { self: 2000, opponent: 2000 },
    ])
    await Promise.resolve()
    const request = worker().requests[1]
    if (request?.type !== 'infer') throw new Error('expected an inference request')
    expect(request).toMatchObject({ eloSelf: Float32Array.of(800, 2000) })

    const policy = new Float32Array(MOVE_VOCABULARY_SIZE * 2)
    policy[moveIndex('e2e4')] = 5
    policy[MOVE_VOCABULARY_SIZE + moveIndex('d2d4')] = 5
    worker().reply({ type: 'result', id: request.id, policy, value: new Float32Array(6) })
    const [low, high] = await analyses
    expect(low?.moves[0]?.uci).toBe('e2e4')
    expect(high?.moves[0]?.uci).toBe('d2d4')
  })

  it('surfaces load errors and can retry with a fresh worker', async () => {
    const { engine, workers, worker } = setup()
    const failing = engine.load()
    worker().reply({ type: 'load-error', message: 'missing' })
    await expect(failing).rejects.toThrow('missing')
    expect(engine.getStatus()).toEqual({ phase: 'error', message: 'missing' })
    expect(workers[0]?.terminate).toHaveBeenCalled()

    const retry = engine.load()
    expect(workers).toHaveLength(2)
    worker().reply({ type: 'ready', fromCache: true })
    await expect(retry).resolves.toBeUndefined()
  })
})
