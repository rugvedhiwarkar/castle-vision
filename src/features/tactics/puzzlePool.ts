import { z } from 'zod'
import type { Puzzle } from './puzzle'

/** Served from public/data; produced by scripts/build-puzzle-pool.ts. */
const POOL_URL = `${import.meta.env.BASE_URL}data/puzzles.v2.json`

const poolFileSchema = z.object({
  version: z.literal(2),
  source: z.string(),
  generatedAt: z.string(),
  puzzles: z.array(
    z.tuple([
      z.string().min(1),
      z.string().min(1),
      z.string().min(1),
      z.number().int().positive(),
      z.string(),
    ]),
  ),
})

export interface PuzzlePool {
  readonly puzzles: readonly Puzzle[]
  readonly byId: ReadonlyMap<string, Puzzle>
  readonly source: string
}

export function decodePool(data: unknown): PuzzlePool {
  const file = poolFileSchema.parse(data)
  const puzzles = file.puzzles.map(([id, fen, moves, rating, themes]): Puzzle => ({
    id,
    fen,
    moves: moves.split(' '),
    rating,
    themes: themes ? themes.split(' ') : [],
  }))
  return { puzzles, byId: new Map(puzzles.map((puzzle) => [puzzle.id, puzzle])), source: file.source }
}

let pending: Promise<PuzzlePool> | undefined

/** Loads the pool once per session; failed loads are not cached so a retry can succeed. */
export function loadPuzzlePool(fetchImpl: typeof fetch = fetch): Promise<PuzzlePool> {
  pending ??= fetchImpl(POOL_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Failed to load puzzles (HTTP ${response.status})`)
      return response.json() as Promise<unknown>
    })
    .then(decodePool)
    .catch((error: unknown) => {
      pending = undefined
      throw error
    })
  return pending
}
