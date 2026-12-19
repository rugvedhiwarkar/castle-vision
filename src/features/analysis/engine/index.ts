import { SHARED_BUILD } from '@/app/buildConfig'
import { ENGINE_BUILDS, type EngineBuild, type EngineBuildId } from './builds'
import { StockfishEngine, type UciWorker } from './StockfishEngine'

/** Stockfish.js reads the engine's URL from the worker's hash, which keeps the version query intact. */
const createWorker = (build: EngineBuild): UciWorker =>
  new Worker(`${build.scriptUrl}#${encodeURIComponent(build.wasmUrl)}`) as UciWorker

const lite = new StockfishEngine(ENGINE_BUILDS.lite, createWorker)

/**
 * One engine per build. Nothing is downloaded or started until a search needs it. Shared builds
 * leave the full build out (it is over the host's file limit), so a stored choice of it gets lite.
 */
export const stockfish: Readonly<Record<EngineBuildId, StockfishEngine>> = {
  lite,
  full: SHARED_BUILD ? lite : new StockfishEngine(ENGINE_BUILDS.full, createWorker),
}

export { ENGINE_BUILDS, type EngineBuild, type EngineBuildId } from './builds'
export type { AnalyseOptions, EngineAnalysis, EngineStatus } from './StockfishEngine'
export type { EngineLine, Score, SearchLimits } from './uci'
