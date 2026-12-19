/**
 * Builds the puzzle sets of the course Middlegame: Foundation
 * (docs/plans/middlegame-course.md, "Positions and puzzles").
 *
 *   npm run data:middlegame-puzzles [-- path/to/lichess_db_puzzle.csv.zst]
 *
 * Reads the Lichess puzzle dump (CC0, already in .cache/) and, for each motif, keeps puzzles rated
 * 800–1399 that pass the tiered quality filter (strict from 1000, relaxed below), leaving out
 * endgames and long lines. Writes the sets, easy to hard, to public/data/middlegame/, with a
 * provenance log and the counts per motif, and samples decisive puzzles for the flipped defence
 * exercises (`npm run data:middlegame-exercises` scores those).
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { MOTIFS, type MotifId } from '../src/features/middlegame/motifs.ts'
import {
  bandOf,
  BAND_WIDTH,
  chooseSet,
  defenceKind,
  MAX_PLIES,
  motifsOf,
  usable,
  type PuzzleRow,
} from './lib/middlegamePuzzles.ts'
import { goodPuzzle } from './lib/openingExamples.ts'
import { zstdLines } from './lib/zstd.ts'

const INPUT = resolve(process.argv[2] ?? '.cache/lichess_db_puzzle.csv.zst')
const OUTPUT_DIR = resolve('public/data/middlegame')
const FLIPPED = resolve('.cache/middlegame-flipped.json')
/** Puzzles kept per motif and hundred-point band: enough for a chapter's set and for reviews. */
const PER_BAND = 20
/** Flipped candidates sampled per kind of danger and band, before Stockfish checks them. */
const FLIPPED_PER_BAND = 40
const SEED = 0x6d696464 // "midd"
const BANDS = [800, 900, 1000, 1100, 1200, 1300]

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

interface Count {
  inBand: number
  good: number
  usable: number
  bands: Record<string, number>
}

async function main(): Promise<void> {
  if (!existsSync(INPUT)) throw new Error(`No puzzle file at ${INPUT}.`)
  const input = await readFile(INPUT)
  const sha256 = createHash('sha256').update(input).digest('hex')
  const rng = mulberry32(SEED)
  const counts = new Map<MotifId, Count>(
    MOTIFS.map((motif) => [motif.id, { inBand: 0, good: 0, usable: 0, bands: {} }]),
  )
  const rows = new Map<MotifId, PuzzleRow[]>(MOTIFS.map((motif) => [motif.id, []]))
  const flipped = new Map<string, { seen: number; items: PuzzleRow[] }>()
  let header = false
  let total = 0

  for (const line of zstdLines(input)) {
    if (!line) continue
    if (!header) {
      header = true
      continue
    }
    total += 1
    const [
      id = '',
      fen = '',
      moves = '',
      rating = '',
      deviation = '',
      popularity = '',
      plays = '',
      themes = '',
      game = '',
    ] = line.split(',')
    const band = bandOf(Number(rating))
    if (band === null) continue
    const row: PuzzleRow = {
      id,
      fen,
      moves,
      rating: Number(rating),
      deviation: Number(deviation),
      popularity: Number(popularity),
      plays: Number(plays),
      themes: themes.split(' ').filter(Boolean),
      game,
    }
    const good = goodPuzzle(row)
    const fits = usable(row)
    for (const motif of motifsOf(row.themes)) {
      const count = counts.get(motif)
      if (!count) continue
      count.inBand += 1
      if (good) count.good += 1
      if (!fits) continue
      count.usable += 1
      count.bands[band] = (count.bands[band] ?? 0) + 1
      rows.get(motif)?.push(row)
    }
    const danger = fits && row.themes.includes('middlegame') ? defenceKind(row.themes) : null
    if (danger) {
      const key = `${danger}@${band}`
      const sample = flipped.get(key) ?? { seen: 0, items: [] }
      sample.seen += 1
      if (sample.items.length < FLIPPED_PER_BAND) sample.items.push(row)
      else {
        const slot = Math.floor(rng() * sample.seen)
        if (slot < FLIPPED_PER_BAND) sample.items[slot] = row
      }
      flipped.set(key, sample)
    }
  }

  const sets = MOTIFS.map((motif) => ({
    motif: motif.id,
    puzzles: chooseSet(rows.get(motif.id) ?? [], motif.id, PER_BAND).map(
      (row) => [row.id, row.fen, row.moves, row.rating, row.themes.join(' ')] as const,
    ),
  }))
  const date = new Date().toISOString().slice(0, 10)
  const filter =
    'rated 800–1399; from 1000: deviation ≤ 90, popularity ≥ 85, plays ≥ 1000; below 1000: deviation ≤ 100, ' +
    `popularity ≥ 80, plays ≥ 300; no endgame puzzles; at most ${MAX_PLIES} plies; the ${PER_BAND} cleanest, ` +
    `then most played, per motif and ${BAND_WIDTH}-point band`

  await mkdir(OUTPUT_DIR, { recursive: true })
  await writeFile(
    resolve(OUTPUT_DIR, 'puzzles.v1.json'),
    `${JSON.stringify({
      version: 1,
      source: 'Lichess puzzle database (https://database.lichess.org/#puzzles), CC0',
      sets,
    })}\n`,
  )
  const table = MOTIFS.map((motif) => {
    const count = counts.get(motif.id)
    return {
      motif: motif.id,
      themes: motif.themes,
      inBand: count?.inBand ?? 0,
      passFilter: count?.good ?? 0,
      usable: count?.usable ?? 0,
      usableByBand: count?.bands ?? {},
      kept: sets.find((set) => set.motif === motif.id)?.puzzles.length ?? 0,
    }
  })
  await writeFile(
    resolve(OUTPUT_DIR, 'puzzles.provenance.json'),
    `${JSON.stringify(
      {
        source: basename(INPUT),
        sha256,
        licence: 'CC0 (database.lichess.org)',
        filter,
        date,
        scanned: total,
        motifs: table,
      },
      null,
      2,
    )}\n`,
  )
  await writeFile(
    FLIPPED,
    `${JSON.stringify({
      source: basename(INPUT),
      sha256,
      date,
      seen: Object.fromEntries([...flipped].map(([key, sample]) => [key, sample.seen])),
      puzzles: [...flipped].flatMap(([key, sample]) =>
        sample.items.map((row) => ({ danger: key.split('@')[0], ...row })),
      ),
    })}\n`,
  )

  console.log(`${total} puzzles scanned`)
  console.log(`motif | in band | pass filter | usable | kept | usable per band ${BANDS.join(' ')}`)
  for (const row of table)
    console.log(
      `${row.motif} | ${row.inBand} | ${row.passFilter} | ${row.usable} | ${row.kept} | ${BANDS.map((band) => row.usableByBand[band] ?? 0).join(' ')}`,
    )
  console.log(
    'Flipped candidates seen:',
    Object.fromEntries([...flipped].map(([key, sample]) => [key, sample.seen])),
  )
}

await main()
