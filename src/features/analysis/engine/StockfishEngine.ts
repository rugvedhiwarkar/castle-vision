import { sideToMove } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import type { EngineBuild, EngineBuildId } from './builds'
import { goCommand, parseBestMove, parseInfo, type EngineLine, type InfoLine, type SearchLimits } from './uci'

export type EngineStatus =
  | { phase: 'idle' }
  | { phase: 'loading'; loaded: number; total: number }
  | { phase: 'ready' }
  | { phase: 'error'; message: string }

/** What the engine thinks of a position so far, or finally once `done`. */
export interface EngineAnalysis {
  fen: string
  /** Best line first; fewer than requested when the position has fewer legal moves. */
  lines: readonly EngineLine[]
  /** Depth of the best line (0 before the first result). */
  depth: number
  nodes: number | null
  nps: number | null
  done: boolean
  /** The engine's choice once done; null if it has not finished or there is no legal move. */
  bestMove: string | null
}

export interface AnalyseOptions {
  limits: SearchLimits
  /** How many candidate moves to report (Stockfish's MultiPV). Defaults to 1. */
  multiPv?: number
  /** Stops the search; the promise then rejects with the signal's reason. */
  signal?: AbortSignal
  /** Called with every improved result while the engine thinks. */
  onUpdate?: (analysis: EngineAnalysis) => void
}

/** Download progress that Stockfish.js posts before its first line of output. */
interface ProgressMessage {
  loaded: number
  total: number
}

/** The slice of the Worker API the engine uses; injectable for tests. */
export interface UciWorker {
  postMessage(command: string): void
  terminate(): void
  addEventListener(type: 'message', listener: (event: MessageEvent<string | ProgressMessage>) => void): void
  addEventListener(type: 'error', listener: (event: ErrorEvent) => void): void
}

interface Search {
  fen: string
  toMove: Color
  options: AnalyseOptions
  lines: Map<number, InfoLine>
  /** Set once the caller gave up; output still arriving for it is ignored. */
  cancelled: boolean
  resolve: (analysis: EngineAnalysis) => void
  reject: (reason: unknown) => void
  detach: () => void
}

/** Sends one UCI command. */
const send = (worker: UciWorker, command: string) =>
  // A worker has no target origin; this rule is written for window.postMessage.
  // oxlint-disable-next-line unicorn/require-post-message-target-origin
  worker.postMessage(command)

const abortReason = (signal: AbortSignal): unknown =>
  signal.reason ?? new DOMException('The analysis was cancelled.', 'AbortError')

/**
 * Main-thread client for a Stockfish.js worker. Searches run one at a time in the order
 * they were asked for; a new search only starts after Stockfish has confirmed the previous
 * one ended (`bestmove`), so its late output can never be mistaken for the new position's.
 * Exposes its loading state as an external store for React.
 */
export class StockfishEngine {
  readonly #build: EngineBuild
  readonly #createWorker: (build: EngineBuild) => UciWorker
  readonly #listeners = new Set<() => void>()
  readonly #queue: Search[] = []
  #status: EngineStatus = { phase: 'idle' }
  #worker: UciWorker | null = null
  #ready: Promise<void> | null = null
  #current: Search | null = null
  #multiPv = 1

  constructor(build: EngineBuild, createWorker: (build: EngineBuild) => UciWorker) {
    this.#build = build
    this.#createWorker = createWorker
  }

  /** The build this engine runs, which a shared build may substitute for the one chosen. */
  get buildId(): EngineBuildId {
    return this.#build.id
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

  /** Starts the engine (downloading it on first use). Safe to call repeatedly. */
  load(): Promise<void> {
    this.#ready ??= this.#start()
    return this.#ready
  }

  async #start(): Promise<void> {
    this.#setStatus({ phase: 'loading', loaded: 0, total: this.#build.wasmBytes })
    try {
      await this.#checkFilesExist()
      await this.#handshake()
      this.#setStatus({ phase: 'ready' })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.#teardown(new Error(message))
      this.#setStatus({ phase: 'error', message })
      throw new Error(message, { cause: error })
    }
  }

  /**
   * A missing engine file makes Stockfish.js fail inside its worker without any event the
   * page can see, so check first. Network failures pass: the browser may still have the
   * file cached.
   */
  async #checkFilesExist() {
    let response: Response
    try {
      response = await fetch(this.#build.wasmUrl, { method: 'HEAD' })
    } catch {
      return
    }
    // The dev server answers unknown paths with the app's HTML page.
    const html = response.headers.get('content-type')?.includes('text/html') ?? false
    if (response.status === 404 || (response.ok && html)) {
      throw new Error(
        `The Stockfish engine files are missing. Run \`${this.#build.fetchCommand}\` and reload.`,
      )
    }
  }

  #handshake(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const worker = this.#createWorker(this.#build)
      this.#worker = worker
      let handshaking = true
      worker.addEventListener('error', (event) => {
        const message = event.message || 'The Stockfish worker crashed.'
        if (handshaking) {
          handshaking = false
          reject(new Error(message))
        } else {
          this.#teardown(new Error(message))
          this.#setStatus({ phase: 'error', message })
        }
      })
      worker.addEventListener('message', ({ data }) => {
        if (typeof data !== 'string') {
          if (handshaking) this.#setStatus({ phase: 'loading', loaded: data.loaded, total: data.total })
          return
        }
        if (handshaking) {
          if (data === 'uciok') send(worker, 'isready')
          else if (data === 'readyok') {
            handshaking = false
            resolve()
          }
          return
        }
        this.#receive(data)
      })
      send(worker, 'uci')
    })
  }

  /**
   * Analyses `fen` until the limits are reached. The FEN is validated first, since
   * Stockfish crashes on impossible positions instead of reporting them.
   */
  analyse(fen: string, options: AnalyseOptions): Promise<EngineAnalysis> {
    const { signal } = options
    if (signal?.aborted) return Promise.reject(abortReason(signal))
    let toMove: Color
    try {
      toMove = sideToMove(fen)
      goCommand(options.limits)
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)))
    }

    return new Promise<EngineAnalysis>((resolve, reject) => {
      const onAbort = () => this.#cancel(search, signal ? abortReason(signal) : undefined)
      const search: Search = {
        fen,
        toMove,
        options,
        lines: new Map(),
        cancelled: false,
        resolve,
        reject,
        detach: () => signal?.removeEventListener('abort', onAbort),
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      this.#queue.push(search)
      this.load().then(
        () => this.#pump(),
        (error: unknown) => this.#cancel(search, error),
      )
    })
  }

  /** Stops the worker; a later `load()` starts afresh. */
  dispose() {
    this.#teardown(new Error('Stockfish was stopped.'))
    this.#setStatus({ phase: 'idle' })
  }

  #pump() {
    const worker = this.#worker
    if (this.#current || !worker || this.#status.phase !== 'ready') return
    const search = this.#queue.shift()
    if (!search) return
    this.#current = search
    const multiPv = search.options.multiPv ?? 1
    if (multiPv !== this.#multiPv) {
      send(worker, `setoption name MultiPV value ${multiPv}`)
      this.#multiPv = multiPv
    }
    send(worker, `position fen ${search.fen}`)
    send(worker, goCommand(search.options.limits))
  }

  #receive(line: string) {
    const search = this.#current
    if (!search) return
    const bestMove = parseBestMove(line)
    if (bestMove !== undefined) {
      this.#current = null
      if (!search.cancelled) {
        search.detach()
        search.resolve(snapshot(search, true, bestMove))
      }
      this.#pump()
      return
    }
    if (search.cancelled) return
    const info = parseInfo(line, search.toMove)
    if (!info) return
    search.lines.set(info.rank, info)
    search.options.onUpdate?.(snapshot(search, false, null))
  }

  #cancel(search: Search, reason: unknown) {
    if (search.cancelled) return
    search.cancelled = true
    search.detach()
    search.reject(reason)
    const queued = this.#queue.indexOf(search)
    if (queued >= 0) this.#queue.splice(queued, 1)
    // The running search is only forgotten once Stockfish confirms it stopped.
    else if (this.#current === search && this.#worker) send(this.#worker, 'stop')
  }

  #teardown(reason: Error) {
    this.#worker?.terminate()
    this.#worker = null
    this.#ready = null
    this.#multiPv = 1
    const searches = [...(this.#current ? [this.#current] : []), ...this.#queue.splice(0)]
    this.#current = null
    for (const search of searches) {
      if (search.cancelled) continue
      search.cancelled = true
      search.detach()
      search.reject(reason)
    }
  }
}

function snapshot(search: Search, done: boolean, bestMove: string | null): EngineAnalysis {
  const lines = [...search.lines.values()].toSorted((a, b) => a.rank - b.rank)
  const best = search.lines.get(1)
  return {
    fen: search.fen,
    lines: lines.map(({ rank, depth, score, pv }) => ({ rank, depth, score, pv })),
    depth: best?.depth ?? 0,
    nodes: best?.nodes ?? null,
    nps: best?.nps ?? null,
    done,
    bestMove,
  }
}
