import {
  decodePolicy,
  encodePosition,
  expectedScore,
  MOVE_VOCABULARY_SIZE,
  type LegalMove,
  type MoveProbability,
} from './maia3'
import type { ModelSource, WorkerRequest, WorkerResponse } from './protocol'

export type EngineStatus =
  /** Not loaded yet; `cached` says whether starting needs a download (`null` until known). */
  | { phase: 'idle'; cached: boolean | null }
  | { phase: 'loading'; loaded: number; total: number }
  | { phase: 'ready' }
  | { phase: 'error'; message: string }

export interface Ratings {
  /** Maia's rating. */
  self: number
  /** The rating of the player Maia faces. */
  opponent: number
}

export interface Analysis {
  /** Every legal move with the probability Maia plays it, most likely first. */
  moves: MoveProbability[]
  /** Maia's predicted score for the side to move (win 1, draw ½, loss 0). */
  expectedScore: number
}

/** The slice of the Worker API the engine uses; injectable for tests. */
export interface EngineWorker {
  postMessage(message: WorkerRequest, transfer: Transferable[]): void
  terminate(): void
  addEventListener(type: 'message', listener: (event: MessageEvent<WorkerResponse>) => void): void
  addEventListener(type: 'error', listener: (event: ErrorEvent) => void): void
}

interface PendingAnalysis {
  legalMoves: LegalMove[]
  resolve: (analyses: Analysis[]) => void
  reject: (error: Error) => void
}

/** Value logits per batch entry (loss, draw, win). */
const VALUE_SIZE = 3

/**
 * Main-thread client for the Maia worker. Encodes positions, matches answers to
 * requests and exposes its loading state as an external store for React.
 */
export class MaiaEngine {
  readonly #source: ModelSource
  readonly #createWorker: () => EngineWorker
  readonly #listeners = new Set<() => void>()
  readonly #pending = new Map<number, PendingAnalysis>()
  #status: EngineStatus = { phase: 'idle', cached: null }
  #worker: EngineWorker | null = null
  #ready: Promise<void> | null = null
  #nextId = 1

  constructor(source: ModelSource, createWorker: () => EngineWorker) {
    this.#source = source
    this.#createWorker = createWorker
  }

  readonly getStatus = (): EngineStatus => this.#status

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  #setStatus(status: EngineStatus) {
    this.#status = status
    this.#listeners.forEach((listener) => listener())
  }

  /** Finds out, without downloading anything, whether the model is already stored. */
  async probe(): Promise<void> {
    if (this.#status.phase !== 'idle' || this.#status.cached !== null) return
    let cached = false
    try {
      cached = (await (await caches.open(this.#source.cacheName)).match(this.#source.url)) !== undefined
    } catch {
      // Without Cache Storage the model is always downloaded.
    }
    if (this.#status.phase === 'idle') this.#setStatus({ phase: 'idle', cached })
  }

  /** Loads the model (downloading it on first use). Safe to call repeatedly. */
  load(): Promise<void> {
    this.#ready ??= new Promise<void>((resolve, reject) => {
      const worker = this.#createWorker()
      this.#worker = worker
      this.#setStatus({ phase: 'loading', loaded: 0, total: this.#source.bytes })

      const fail = (message: string) => {
        this.#teardown(new Error(message))
        this.#setStatus({ phase: 'error', message })
        reject(new Error(message))
      }

      worker.addEventListener('error', (event) => fail(event.message || 'The Maia worker crashed.'))
      worker.addEventListener('message', ({ data }) => {
        switch (data.type) {
          case 'progress':
            this.#setStatus({ phase: 'loading', loaded: data.loaded, total: data.total })
            break
          case 'ready':
            this.#setStatus({ phase: 'ready' })
            resolve()
            break
          case 'load-error':
            fail(data.message)
            break
          case 'result':
            this.#settle(data.id, (pending) => {
              const size = data.value.length / VALUE_SIZE
              pending.resolve(
                Array.from({ length: size }, (_, entry) => ({
                  moves: decodePolicy(
                    data.policy.subarray(entry * MOVE_VOCABULARY_SIZE, (entry + 1) * MOVE_VOCABULARY_SIZE),
                    pending.legalMoves,
                  ),
                  expectedScore: expectedScore(
                    data.value.subarray(entry * VALUE_SIZE, (entry + 1) * VALUE_SIZE),
                  ),
                })),
              )
            })
            break
          case 'infer-error':
            this.#settle(data.id, (pending) => pending.reject(new Error(data.message)))
            break
        }
      })
      worker.postMessage({ type: 'load', source: this.#source }, [])
    })
    return this.#ready
  }

  /** Maia's move probabilities in `fen`, with Maia as the side to move. */
  async analyse(fen: string, ratings: Ratings): Promise<Analysis> {
    const [analysis] = await this.analyseAt(fen, [ratings])
    if (!analysis) throw new Error('Maia gave no answer.')
    return analysis
  }

  /** The same position at several pairs of ratings, in one model run; answers in the same order. */
  async analyseAt(fen: string, ratings: readonly Ratings[]): Promise<Analysis[]> {
    await this.load()
    const worker = this.#worker
    if (!worker) throw new Error('Maia is not loaded.')
    const { tokens, legalMoves } = encodePosition(fen)
    const eloSelf = Float32Array.from(ratings, (pair) => pair.self)
    const eloOppo = Float32Array.from(ratings, (pair) => pair.opponent)
    const id = this.#nextId++
    return new Promise<Analysis[]>((resolve, reject) => {
      this.#pending.set(id, { legalMoves, resolve, reject })
      worker.postMessage({ type: 'infer', id, tokens, eloSelf, eloOppo }, [
        tokens.buffer,
        eloSelf.buffer,
        eloOppo.buffer,
      ])
    })
  }

  /** Stops the worker; a later `load()` starts afresh. */
  dispose() {
    this.#teardown(new Error('Maia was stopped.'))
    this.#setStatus({ phase: 'idle', cached: null })
  }

  #settle(id: number, settle: (pending: PendingAnalysis) => void) {
    const pending = this.#pending.get(id)
    if (!pending) return
    this.#pending.delete(id)
    settle(pending)
  }

  #teardown(reason: Error) {
    this.#worker?.terminate()
    this.#worker = null
    this.#ready = null
    this.#pending.forEach((pending) => pending.reject(reason))
    this.#pending.clear()
  }
}
