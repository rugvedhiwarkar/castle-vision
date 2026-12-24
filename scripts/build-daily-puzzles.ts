/**
 * Chooses the Daily Puzzle for each day of three years, from the bundled pool (Lichess, CC0).
 *
 *   npm run data:daily-puzzles
 *
 * The week climbs: easiest on Monday, hardest on Sunday, so everyone has days that suit them. Every puzzle asks for two
 * or three moves, and an idea does not come back within three days. Days already played must keep their puzzle, so an
 * existing file is only ever added to; browsers keep it for good, so a longer list also needs a new file name
 * (src/features/tactics/daily/puzzles.ts).
 */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const POOL = resolve('public/data/puzzles.v2.json')
const OUTPUT = resolve('public/data/daily-puzzles.v1.json')
const DAYS = 3 * 364
const SEED = 0x6461696c // "dail"
/** The list starts on FIRST_DAY (daily/schedule.ts), a Thursday. */
const FIRST_WEEKDAY = 3
/** Ratings from Monday to Sunday. */
const WEEK: readonly (readonly [from: number, to: number])[] = [
  [700, 900],
  [900, 1050],
  [1050, 1200],
  [1200, 1350],
  [1350, 1500],
  [1500, 1700],
  [1700, 1950],
]
/** The setup move, then two or three of the player's with the replies between them. */
const LENGTHS: ReadonlySet<number> = new Set([4, 6])
const IDEA_GAP = 3
/** Themes that say when or how long, not what the idea is. */
const NOT_IDEAS =
  /^(?:short|long|veryLong|oneMove|crushing|advantage|equality|master|masterVsMaster|superGM|opening|middlegame|endgame|mate)$/

type Entry = [id: string, fen: string, moves: string, rating: number, themes: string]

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

const ideasOf = (entry: Entry): string[] => entry[4].split(' ').filter((theme) => !NOT_IDEAS.test(theme))

const pool = JSON.parse(await readFile(POOL, 'utf8')) as { source: string; puzzles: Entry[] }
const existing = await readFile(OUTPUT, 'utf8').then(
  (text) => (JSON.parse(text) as { puzzles: Entry[] }).puzzles,
  () => [],
)

const rng = mulberry32(SEED + existing.length)
const chosen: Entry[] = [...existing]
const used = new Set(chosen.map(([id]) => id))
while (chosen.length < DAYS) {
  const [from, to] = WEEK[(chosen.length + FIRST_WEEKDAY) % 7] ?? [0, 0]
  const recent = new Set(chosen.slice(-IDEA_GAP).flatMap(ideasOf))
  const candidates = pool.puzzles.filter(
    (entry) =>
      !used.has(entry[0]) &&
      entry[3] >= from &&
      entry[3] < to &&
      LENGTHS.has(entry[2].split(' ').length) &&
      ideasOf(entry).length > 0 &&
      !ideasOf(entry).some((idea) => recent.has(idea)),
  )
  const entry = candidates[Math.floor(rng() * candidates.length)]
  if (!entry) throw new Error(`No puzzle left for day ${chosen.length + 1}`)
  used.add(entry[0])
  chosen.push(entry)
}

await writeFile(
  OUTPUT,
  `${JSON.stringify({
    version: 2,
    source: pool.source,
    generatedAt: new Date().toISOString().slice(0, 10),
    puzzles: chosen,
  })}\n`,
)
console.log(`${chosen.length} days, ${chosen.length - existing.length} of them new, in ${OUTPUT}`)
