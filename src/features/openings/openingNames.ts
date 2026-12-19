import { z } from 'zod'
import { positionKey } from '@/lib/chess/position'

/** Served from public/data; produced by scripts/build-opening-names.ts. */
const NAMES_URL = `${import.meta.env.BASE_URL}data/opening-names.v1.json`

const namesFileSchema = z.object({
  version: z.literal(1),
  source: z.string(),
  entries: z.array(z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)])),
})

export interface OpeningName {
  eco: string
  name: string
}

export interface OpeningNames {
  /** The name of the opening at this exact position (any full FEN). */
  at(fen: string): OpeningName | undefined
  readonly source: string
}

export function decodeOpeningNames(data: unknown): OpeningNames {
  const file = namesFileSchema.parse(data)
  const byKey = new Map(file.entries.map(([key, eco, name]) => [key, { eco, name }]))
  return { at: (fen) => byKey.get(positionKey(fen)), source: file.source }
}

/**
 * The most specific name along a sequence of positions: the last one that has a name.
 * Lines run past the named theory, so the final position itself is usually unnamed.
 */
export function deepestName(names: OpeningNames, fens: readonly string[]): OpeningName | undefined {
  for (let i = fens.length - 1; i >= 0; i -= 1) {
    const fen = fens[i]
    const name = fen === undefined ? undefined : names.at(fen)
    if (name) return name
  }
  return undefined
}

let pending: Promise<OpeningNames> | undefined

/** Loads the names once per session; failed loads are not cached so a retry can succeed. */
export function loadOpeningNames(fetchImpl: typeof fetch = fetch): Promise<OpeningNames> {
  pending ??= fetchImpl(NAMES_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Failed to load opening names (HTTP ${response.status})`)
      return response.json() as Promise<unknown>
    })
    .then(decodeOpeningNames)
    .catch((error: unknown) => {
      pending = undefined
      throw error
    })
  return pending
}
