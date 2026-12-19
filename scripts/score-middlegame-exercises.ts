/**
 * Builds the exercise pool of the course Middlegame: Foundation
 * (docs/plans/middlegame-course.md, "Judging").
 *
 *   npm run data:middlegame-exercises
 *
 * Two kinds of exercise go in. Flipped puzzles: a Lichess puzzle's first move is the blunder, so
 * the position before it, shown to the side about to blunder, becomes "find a safe move"; Stockfish
 * keeps those where the blunder really loses and only some moves are safe, and the chosen ones are
 * written to scripts/data/middlegame/defence-*.json. Hand-chosen sets: the other files in that
 * folder. Stockfish scores every legal move, the app's judge checks that each exercise has a right
 * answer, and the pool goes to public/data/middlegame/exercises.v1.json with a provenance log per
 * set. Scores are cached in .cache/middlegame-exercise-scores.json.
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'
import { z } from 'zod'
import { chooseFlipped, type FlippedCandidate } from './lib/middlegameExercises.ts'
import { scoreAllMoves } from './lib/scoreMoves.ts'
import { startStockfish, type LocalEngine } from './lib/stockfish.ts'

const SPECS = resolve('scripts/data/middlegame')
const OUTPUT_DIR = resolve('public/data/middlegame')
const OUTPUT = join(OUTPUT_DIR, 'exercises.v1.json')
const REPORT = resolve('.cache/middlegame-exercise-report.json')
const CACHE = resolve('.cache/middlegame-exercise-scores.json')
const FLIPPED = resolve('.cache/middlegame-flipped.json')
const GAME_FILE = resolve('.cache/lichess-2015-01.sha256')
const DEPTH = 13
const ENGINES = 8
const ENGINE = `Stockfish 19 lite (stockfish.js), every legal move, the position after it searched to depth ${DEPTH}`
/** The rule a flipped puzzle's miss brings back. */
const FLIPPED_CARD = 'last-move'

const specSchema = z.object({
  set: z.string().min(1),
  title: z.string(),
  exercises: z.array(
    z.object({
      id: z.string().min(1),
      fen: z.string().min(1),
      lastMove: z.string().optional(),
      idea: z.string().min(1),
      card: z.string().min(1),
      trap: z.object({ move: z.string(), reply: z.string().optional() }).optional(),
      source: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('game'), url: z.string().url() }),
        z.object({ kind: z.literal('puzzle'), id: z.string().min(1) }),
        z.object({ kind: z.literal('set-up') }),
      ]),
      /** Why it was chosen, for the person choosing; not shown in the app. */
      note: z.string().optional(),
    }),
  ),
})
type Spec = z.infer<typeof specSchema>

interface Judge {
  judgeIdea(exercise: Scored, uci: string): { kind: string }
  rightIdeaMoves(exercise: Scored): string[]
}
interface Scored {
  fen: string
  idea: string
  scores: Record<string, number>
}

const sanOf = (fen: string, uci: string) =>
  new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined })
    .san

type Cache = Record<string, Record<string, number>>
const cacheKey = (fen: string) => `${DEPTH}|${fen}`

async function scoreMissing(fens: readonly string[], cache: Cache, engines: LocalEngine[]): Promise<void> {
  const queue = [...new Set(fens)].filter((fen) => !cache[cacheKey(fen)])
  const total = queue.length
  if (total === 0) return
  while (engines.length < Math.min(ENGINES, total)) {
    // Started one after another: each loads its own copy of the network.
    // oxlint-disable-next-line no-await-in-loop
    engines.push(await startStockfish())
  }
  let done = 0
  await Promise.all(
    engines.map(async (engine) => {
      for (let fen = queue.shift(); fen; fen = queue.shift()) {
        // Each engine takes the next position when it is free.
        // oxlint-disable-next-line no-await-in-loop
        cache[cacheKey(fen)] = await scoreAllMoves(engine, fen, DEPTH)
        done += 1
        if (done % 50 === 0) {
          console.log(`  ${done} of ${total} positions scored`)
          // oxlint-disable-next-line no-await-in-loop -- a long run keeps what it has done
          await writeFile(CACHE, JSON.stringify(cache))
        }
      }
    }),
  )
  await writeFile(CACHE, JSON.stringify(cache))
}

async function flippedSets(cache: Cache, engines: LocalEngine[]): Promise<void> {
  if (!existsSync(FLIPPED)) return
  const { puzzles } = JSON.parse(await readFile(FLIPPED, 'utf8')) as { puzzles: FlippedCandidate[] }
  await scoreMissing(
    puzzles.map(({ fen }) => fen),
    cache,
    engines,
  )
  const chosen = chooseFlipped(puzzles, (fen) => cache[cacheKey(fen)] ?? {})
  await Promise.all(
    [...chosen].map(([danger, items]) => {
      const spec: Spec = {
        set: `defence-${danger}`,
        title: `Flipped puzzles: ${danger}`,
        exercises: items.map(({ puzzle, loss }) => {
          const [move = '', reply] = puzzle.moves.split(' ')
          return {
            id: `flip-${puzzle.id}`,
            fen: puzzle.fen,
            idea: 'safe',
            card: FLIPPED_CARD,
            trap: { move, ...(reply ? { reply } : {}) },
            source: { kind: 'puzzle' as const, id: puzzle.id },
            note: `rated ${puzzle.rating}; the blunder loses ${loss}`,
          }
        }),
      }
      console.log(`${spec.set}: ${spec.exercises.length} exercises`)
      return writeFile(join(SPECS, `${spec.set}.json`), `${JSON.stringify(spec, null, 2)}\n`)
    }),
  )
}

async function main(): Promise<void> {
  const cache: Cache = existsSync(CACHE) ? (JSON.parse(await readFile(CACHE, 'utf8')) as Cache) : {}
  const gameFile = existsSync(GAME_FILE) ? (await readFile(GAME_FILE, 'utf8')).trim() : null
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  })
  const engines: LocalEngine[] = []
  try {
    await mkdir(SPECS, { recursive: true })
    await flippedSets(cache, engines)
    const judge = (await server.ssrLoadModule('/src/features/middlegame/exercises.ts')) as Judge
    const files = (await readdir(SPECS)).filter((name) => name.endsWith('.json')).toSorted()
    const sets = await Promise.all(
      files.map(async (name) => specSchema.parse(JSON.parse(await readFile(join(SPECS, name), 'utf8')))),
    )
    const all = sets.flatMap((set) => set.exercises.map((spec) => ({ set: set.set, spec })))
    const ids = new Set<string>()
    for (const { spec } of all) {
      if (ids.has(spec.id)) throw new Error(`Exercise id ${spec.id} is used twice`)
      ids.add(spec.id)
    }
    await scoreMissing(
      all.map(({ spec }) => spec.fen),
      cache,
      engines,
    )

    let problems = 0
    const report: unknown[] = []
    // oxlint-disable-next-line oxc/no-map-spread -- a new record per item, built once
    const exercises = all.map(({ set, spec }) => {
      const scores = cache[cacheKey(spec.fen)] ?? {}
      const { note: _note, ...fields } = spec
      const exercise = { ...fields, set, scores }
      const right = judge.rightIdeaMoves(exercise)
      const best = Object.entries(scores).toSorted(([, a], [, b]) => b - a)[0]
      if (right.length === 0) {
        problems += 1
        console.log(`NO RIGHT MOVE: ${spec.id} (${spec.fen})`)
      }
      report.push({
        id: spec.id,
        set,
        fen: spec.fen,
        best: best ? { san: sanOf(spec.fen, best[0]), score: best[1] } : null,
        right: right.map((uci) => sanOf(spec.fen, uci)),
        playable: Object.keys(scores)
          .filter((uci) => judge.judgeIdea(exercise, uci).kind === 'playable')
          .map((uci) => sanOf(spec.fen, uci)),
        legal: Object.keys(scores).length,
      })
      return exercise
    })
    await writeFile(REPORT, `${JSON.stringify(report, null, 2)}\n`)
    if (problems > 0) throw new Error(`${problems} exercise(s) have no right move; see ${REPORT}.`)

    await mkdir(OUTPUT_DIR, { recursive: true })
    await writeFile(OUTPUT, `${JSON.stringify({ version: 1, engine: ENGINE, exercises })}\n`)
    const date = new Date().toISOString().slice(0, 10)
    await Promise.all(
      sets.map((set) =>
        writeFile(
          join(OUTPUT_DIR, `${set.set}.provenance.json`),
          `${JSON.stringify(
            {
              set: set.set,
              title: set.title,
              date,
              engine: ENGINE,
              sources: {
                games: gameFile
                  ? `Lichess database, ${gameFile.split(/\s+/)[1] ?? ''} (CC0), sha256 ${gameFile.split(/\s+/)[0] ?? ''}`
                  : 'Lichess database (CC0)',
                puzzles: 'Lichess puzzle database (CC0)',
              },
              exercises: set.exercises.map((spec) => ({
                id: spec.id,
                source:
                  spec.source.kind === 'game'
                    ? spec.source.url
                    : spec.source.kind === 'puzzle'
                      ? `https://lichess.org/training/${spec.source.id}`
                      : 'set up by us',
                idea: spec.idea,
                position: spec.fen,
              })),
            },
            null,
            2,
          )}\n`,
        ),
      ),
    )
    console.log(`${exercises.length} exercises in ${sets.length} sets written to ${OUTPUT}`)
  } finally {
    for (const engine of engines) engine.quit()
    await server.close()
  }
}

await main()
