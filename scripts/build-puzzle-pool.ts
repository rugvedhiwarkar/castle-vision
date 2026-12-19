/**
 * Builds the bundled puzzle pool from the Lichess puzzle database (CC0).
 *
 *   node scripts/build-puzzle-pool.ts [path/to/lichess_db_puzzle.csv.zst]
 *
 * Reads the full dump, keeps only well-established, popular puzzles, and draws a
 * reproducible stratified sample: a general sample per rating band, topped up per
 * (theme, band) so that rare themes (smothered mate, under-promotion, …) can still be
 * practised at every level. Every puzzle of the previous pool version is kept, so
 * existing Woodpecker sets stay valid. Output is a compact tuple-encoded JSON file
 * served from /data and decoded by src/features/tactics/puzzlePool.ts.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { zstdLines } from './lib/zstd.ts'

const INPUT = resolve(process.argv[2] ?? '.cache/lichess_db_puzzle.csv.zst')
const OUTPUT = resolve('public/data/puzzles.v2.json')
/** Puzzles referenced by earlier versions (and so by saved Woodpecker sets) are always kept. */
const PREVIOUS = resolve(process.env.PREVIOUS_POOL ?? 'public/data/puzzles.v2.json')

const FORMAT_VERSION = 2
const MIN_RATING = 400
const MAX_RATING = 2600
const BAND_WIDTH = 100
const PER_BAND = 600
/** Extra puzzles per theme per band, on top of the general sample. */
const PER_THEME_BAND = 12
const SEED = 0x6b696e67 // "king"

/** Quality gates: stable ratings, well liked, widely played, not too long to drill. */
const MAX_RATING_DEVIATION = 90
const MIN_POPULARITY = 85
const MIN_PLAYS = 1_000
/** Long enough for Lichess's "very long" puzzles (four or more moves). */
const MAX_PLIES = 16

type PoolEntry = readonly [id: string, fen: string, moves: string, rating: number, themes: string]

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Fixed-size uniform sample over a stream (Algorithm R). */
class Reservoir<T> {
  readonly items: T[] = []
  private seen = 0
  private readonly capacity: number
  private readonly rng: () => number

  constructor(capacity: number, rng: () => number) {
    this.capacity = capacity
    this.rng = rng
  }

  offer(item: T): void {
    this.seen += 1
    if (this.items.length < this.capacity) {
      this.items.push(item)
      return
    }
    const slot = Math.floor(this.rng() * this.seen)
    if (slot < this.capacity) this.items[slot] = item
  }
}

async function previousIds(): Promise<Set<string>> {
  try {
    const file = JSON.parse(await readFile(PREVIOUS, 'utf8')) as { puzzles: [string, ...unknown[]][] }
    return new Set(file.puzzles.map(([id]) => id))
  } catch {
    return new Set()
  }
}

async function main(): Promise<void> {
  const rng = mulberry32(SEED)
  const bands = new Map<number, Reservoir<PoolEntry>>()
  for (let floor = MIN_RATING; floor < MAX_RATING; floor += BAND_WIDTH) {
    bands.set(floor, new Reservoir(PER_BAND, rng))
  }
  const themeBands = new Map<string, Reservoir<PoolEntry>>()
  const kept = await previousIds()
  const keptEntries = new Map<string, PoolEntry>()

  const lines = zstdLines(await readFile(INPUT))

  let header: string[] | undefined
  let total = 0
  let accepted = 0

  for (const line of lines) {
    if (!header) {
      header = line.split(',')
      const expected = [
        'PuzzleId',
        'FEN',
        'Moves',
        'Rating',
        'RatingDeviation',
        'Popularity',
        'NbPlays',
        'Themes',
      ]
      if (expected.some((column, index) => header?.[index] !== column)) {
        throw new Error(`Unexpected CSV header: ${line}`)
      }
      continue
    }
    total += 1

    const [id, fen, moves, ratingRaw, deviationRaw, popularityRaw, playsRaw, themesRaw] = line.split(',')
    if (!id || !fen || !moves || !themesRaw) continue

    const rating = Number(ratingRaw)
    if (kept.has(id)) {
      keptEntries.set(id, [id, fen, moves, rating, themesRaw.trim()])
      continue
    }
    if (rating < MIN_RATING || rating >= MAX_RATING) continue
    if (Number(deviationRaw) > MAX_RATING_DEVIATION) continue
    if (Number(popularityRaw) < MIN_POPULARITY) continue
    if (Number(playsRaw) < MIN_PLAYS) continue
    if (moves.split(' ').length > MAX_PLIES) continue

    const themes = themesRaw.split(' ').filter(Boolean)
    const entry: PoolEntry = [id, fen, moves, rating, themes.join(' ')]

    const floor = MIN_RATING + Math.floor((rating - MIN_RATING) / BAND_WIDTH) * BAND_WIDTH
    bands.get(floor)?.offer(entry)
    for (const theme of themes) {
      const key = `${theme}@${floor}`
      let reservoir = themeBands.get(key)
      if (!reservoir) {
        reservoir = new Reservoir(PER_THEME_BAND, rng)
        themeBands.set(key, reservoir)
      }
      reservoir.offer(entry)
    }
    accepted += 1
  }

  const missing = [...kept].filter((id) => !keptEntries.has(id))
  if (missing.length > 0)
    throw new Error(`${missing.length} puzzles of the previous pool are no longer in the dump`)

  const unique = new Map<string, PoolEntry>(keptEntries)
  for (const reservoir of [...bands.values(), ...themeBands.values()]) {
    for (const entry of reservoir.items) unique.set(entry[0], entry)
  }
  const puzzles = [...unique.values()].toSorted((a, b) => a[3] - b[3] || a[0].localeCompare(b[0]))

  const output = {
    version: FORMAT_VERSION,
    source: 'Lichess puzzle database (https://database.lichess.org/#puzzles), CC0 1.0',
    generatedAt: new Date().toISOString(),
    fields: ['id', 'fen', 'moves', 'rating', 'themes'],
    puzzles,
  }

  await mkdir(dirname(OUTPUT), { recursive: true })
  await writeFile(OUTPUT, `${JSON.stringify(output)}\n`)

  const bandSummary = [...bands].map(([floor, reservoir]) => `${floor}:${reservoir.items.length}`).join(' ')
  console.log(
    `Scanned ${total.toLocaleString('en-US')} puzzles; ${accepted.toLocaleString('en-US')} passed quality gates.`,
  )
  console.log(`Wrote ${puzzles.length} puzzles to ${OUTPUT}`)
  console.log(`Per band: ${bandSummary}`)
}

await main()
