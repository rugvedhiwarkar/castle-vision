import type { AnalyseOptions, EngineAnalysis, EngineBuildId } from '@/features/analysis/engine'
import type { RecordStore } from '@/lib/storage/recordStore'
import { isAnalysed, type Game, type GameAnalysis, type PositionEval } from './model'
import { buildPuzzle, PUZZLE_MOVETIME_MS } from './puzzles/builder'
import { findCandidates } from './puzzles/candidates'
import type { OwnPuzzle } from './puzzles/model'
import { positionsOf, reviewGame } from './review'

/** Stockfish's thinking time per position (agreed with the owner: about 1.5 minutes a game). */
export const ANALYSIS_MOVETIME_MS = 1000

/** Moves of the engine's line kept per position: enough to explain a mistake, small to store. */
const PV_LENGTH = 12

export type AnalyserStatus =
  | { phase: 'idle' }
  /** Holding back while the player uses the engine on an analysis board. */
  | { phase: 'paused' }
  /** Analysing a game's positions, or making puzzles from its mistakes. */
  | { phase: 'running'; gameId: string; task: 'analysis' | 'puzzles' }
  | { phase: 'error'; message: string }

export interface AnalysingEngine {
  analyse(fen: string, options: AnalyseOptions): Promise<EngineAnalysis>
}

export interface AnalyserDeps {
  store: Pick<RecordStore<Game>, 'get' | 'load' | 'update' | 'subscribe'>
  puzzles: Pick<RecordStore<OwnPuzzle>, 'put'>
  /** The engine to use now, and which build it is (recorded with the analysis). */
  engine: () => { engine: AnalysingEngine; build: EngineBuildId }
  isPaused: () => boolean
  subscribePause: (listener: () => void) => () => void
  now: () => number
  movetimeMs?: number
  puzzleMovetimeMs?: number
  /**
   * Rest after each analysed position, as a share of its search time: 1 rests as long as it
   * searched, halving the processor time analysis takes. 0 (the default) never rests.
   */
  restRatio?: number
  /** Games the player is waiting for (their review is open): these are analysed without rests. */
  isWatched?: (gameId: string) => boolean
  /** Waits `ms`, ending early if `signal` aborts; injectable for tests. */
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>
}

const realSleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      resolve()
    })
  })

/** The game to work on next: the most recently played one queued and not fully analysed. */
export const nextGameToAnalyse = (games: readonly Game[]): Game | undefined =>
  games.toSorted((a, b) => b.playedAt - a.playedAt).find((game) => game.analysisWanted && !isAnalysed(game))

/** The next analysed game whose mistakes have not been turned into puzzles yet. */
export const nextGameToMine = (games: readonly Game[]): Game | undefined =>
  games
    .toSorted((a, b) => b.playedAt - a.playedAt)
    .find((game) => isAnalysed(game) && game.playerColor !== null && game.puzzlesFoundAt === null)

export function toPositionEval(analysis: EngineAnalysis): PositionEval {
  const [best, next] = analysis.lines
  // A finished game has no lines to search; Stockfish then reports only the result.
  if (!best) return { score: { kind: 'cp', value: 0 }, pv: [], depth: 0, second: null }
  const nextMove = next?.pv[0]
  return {
    score: best.score,
    pv: best.pv.slice(0, PV_LENGTH),
    depth: best.depth,
    second: next && nextMove ? { move: nextMove, score: next.score } : null,
  }
}

/** Records one position's evaluation, starting the analysis if needed and completing it when full. */
export function withPositionEval(
  game: Game,
  index: number,
  evaluation: PositionEval,
  context: { build: EngineBuildId; movetimeMs: number; now: number },
): Game {
  const length = game.moves.length + 1
  const base: GameAnalysis = game.analysis ?? {
    build: context.build,
    movetimeMs: context.movetimeMs,
    positions: Array.from({ length }, () => null),
    completedAt: null,
  }
  const positions =
    base.positions.length === length ? [...base.positions] : Array.from({ length }, () => null)
  positions[index] = evaluation
  const complete = positions.every((entry) => entry !== null)
  return { ...game, analysis: { ...base, positions, completedAt: complete ? context.now : null } }
}

const firstMissing = (game: Game): number => {
  const positions = game.analysis?.positions
  if (!positions || positions.length !== game.moves.length + 1) return 0
  const index = positions.indexOf(null)
  return index < 0 ? 0 : index
}

/**
 * Works through unanalysed games one position at a time, saving after each so it can stop
 * at any moment and carry on later. It runs only while the app is open.
 */
export class GameAnalyser {
  readonly #deps: AnalyserDeps
  readonly #listeners = new Set<() => void>()
  #status: AnalyserStatus = { phase: 'idle' }
  #running = false
  /** Bumped on every start, so a loop left over from before a stop never carries on. */
  #generation = 0
  #controller: AbortController | null = null
  /** Wakes the loop when it is waiting for work or for the board to be put away. */
  #wake: (() => void) | null = null

  constructor(deps: AnalyserDeps) {
    this.#deps = deps
  }

  readonly getStatus = (): AnalyserStatus => this.#status

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  #setStatus(status: AnalyserStatus) {
    const current = this.#status
    const same =
      current.phase === status.phase &&
      (current.phase !== 'running' ||
        status.phase !== 'running' ||
        (current.gameId === status.gameId && current.task === status.task))
    if (same && status.phase !== 'error') return
    this.#status = status
    this.#listeners.forEach((listener) => listener())
  }

  /** Starts (or, after an error, restarts) the background loop. Safe to call repeatedly. */
  start() {
    if (this.#running) return
    this.#running = true
    this.#generation += 1
    void this.#loop(this.#generation)
  }

  stop() {
    this.#running = false
    this.#controller?.abort()
    this.#wake?.()
  }

  /** Resolves on the next change of `subscribe`, or when stopped. */
  #waitFor(subscribe: (listener: () => void) => () => void): Promise<void> {
    return new Promise<void>((resolve) => {
      const unsubscribe = subscribe(() => done())
      const done = () => {
        unsubscribe()
        this.#wake = null
        resolve()
      }
      this.#wake = done
    })
  }

  async #loop(generation: number) {
    const { store, isPaused, subscribePause } = this.#deps
    const current = () => this.#running && this.#generation === generation
    try {
      await store.load()
      while (current()) {
        if (isPaused()) {
          this.#setStatus({ phase: 'paused' })
          // The loop waits for the board to be put away.
          // oxlint-disable-next-line no-await-in-loop
          await this.#waitFor(subscribePause)
          continue
        }
        const records = store.get().records
        const game = nextGameToAnalyse(records)
        if (game) {
          this.#setStatus({ phase: 'running', gameId: game.id, task: 'analysis' })
          // One position at a time, by design.
          // oxlint-disable-next-line no-await-in-loop
          await this.#analyseNext(game, current)
          // oxlint-disable-next-line no-await-in-loop
          if (!this.#deps.isWatched?.(game.id)) await this.#rest()
          continue
        }
        const mine = nextGameToMine(records)
        if (mine) {
          this.#setStatus({ phase: 'running', gameId: mine.id, task: 'puzzles' })
          // One game's puzzles at a time.
          // oxlint-disable-next-line no-await-in-loop
          await this.#findPuzzles(mine, current)
          continue
        }
        this.#setStatus({ phase: 'idle' })
        // The loop sleeps until games arrive.
        // oxlint-disable-next-line no-await-in-loop
        await this.#waitFor(store.subscribe)
      }
    } catch (error) {
      if (current()) {
        this.#setStatus({ phase: 'error', message: error instanceof Error ? error.message : String(error) })
      }
    }
    if (this.#generation !== generation) return
    this.#running = false
    this.#controller = null
    if (this.#status.phase !== 'error') this.#setStatus({ phase: 'idle' })
  }

  /** The pause between positions that keeps analysis gentle on the processor; cut short by stop(). */
  async #rest() {
    const { restRatio = 0, movetimeMs = ANALYSIS_MOVETIME_MS, sleep = realSleep } = this.#deps
    const ms = restRatio * movetimeMs
    if (ms <= 0 || !this.#running) return
    const controller = new AbortController()
    this.#controller = controller
    await sleep(ms, controller.signal)
  }

  async #analyseNext(game: Game, current: () => boolean) {
    const { store, engine: currentEngine, now, movetimeMs = ANALYSIS_MOVETIME_MS } = this.#deps
    const fens = positionsOf(game)
    const index = firstMissing(game)
    const fen = fens[index]
    if (fen === undefined) throw new Error(`Game ${game.id} could not be replayed.`)
    const { engine, build } = currentEngine()
    const controller = new AbortController()
    this.#controller = controller
    const result = await engine.analyse(fen, {
      limits: { movetime: movetimeMs },
      // Two lines tell an only move from one of several good ones.
      multiPv: 2,
      signal: controller.signal,
    })
    if (!current()) return
    const evaluation = toPositionEval(result)
    await store.update(game.id, (stored) =>
      withPositionEval(stored, index, evaluation, { build, movetimeMs, now: now() }),
    )
  }

  /**
   * Makes puzzles from one analysed game. Each candidate needs a few engine searches; if the
   * player opens an analysis board meanwhile, the game is left for later and redone whole.
   */
  async #findPuzzles(game: Game, current: () => boolean) {
    const {
      store,
      puzzles,
      engine: currentEngine,
      now,
      isPaused,
      puzzleMovetimeMs = PUZZLE_MOVETIME_MS,
    } = this.#deps
    const review = reviewGame(game)
    const found: OwnPuzzle[] = []
    for (const candidate of review ? findCandidates(game, review) : []) {
      if (!current() || isPaused()) return
      const controller = new AbortController()
      this.#controller = controller
      // Candidates are checked one after another so the engine is never asked twice at once.
      // oxlint-disable-next-line no-await-in-loop
      const puzzle = await buildPuzzle(candidate, currentEngine().engine, {
        now: now(),
        signal: controller.signal,
        movetimeMs: puzzleMovetimeMs,
      })
      if (puzzle) found.push(puzzle)
    }
    if (!current()) return
    await puzzles.put(found)
    await store.update(game.id, (stored) => ({ ...stored, puzzlesFoundAt: now() }))
  }
}
