import { Chess } from 'chess.js'
import { stockfish } from '@/features/analysis/engine'
import { createSyzygyProber } from '@/lib/chess/syzygy/probe'
import { cacheStorageTablebaseCache, createTablebaseClient } from '@/lib/lichess/tablebase'
import { preferencesStore } from '@/preferences/persistence'
import { engineAnswer } from './engineAnswer'
import { createTablebase, type Tablebase, type TablebaseAnswer } from './tablebase'

/**
 * The app's tablebase: table files served from `public/tablebase` (copied there by
 * `npm run data:tablebase`, kept offline by the service worker), Lichess for the rest, and
 * Stockfish where neither can answer.
 */

async function loadTable(file: string): Promise<Uint8Array | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}tablebase/${file}`)
    // The dev server answers unknown files with the app page, so check what came back.
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return null
    return new Uint8Array(await response.arrayBuffer())
  } catch {
    return null
  }
}

/** Depth for judging endgame moves: deep enough for a rook ending, quick enough between moves. */
const ENGINE_DEPTH = 14

/** Every legal move scored by the player's chosen Stockfish build. */
async function engineAnalysis(fen: string, signal?: AbortSignal): Promise<TablebaseAnswer> {
  const engine = stockfish[preferencesStore.get().engineStrength]
  const legal = new Chess(fen).moves().length
  if (legal === 0) return engineAnswer(fen, [])
  const analysis = await engine.analyse(fen, { limits: { depth: ENGINE_DEPTH }, multiPv: legal, signal })
  return engineAnswer(fen, analysis.lines)
}

let instance: Tablebase | null = null

/** One shared instance, so loaded tables and cached answers serve every page. */
export function browserTablebase(): Tablebase {
  instance ??= createTablebase({
    prober: createSyzygyProber(loadTable),
    lichess: createTablebaseClient({ cache: cacheStorageTablebaseCache(), now: Date.now }),
    engine: engineAnalysis,
  })
  return instance
}
