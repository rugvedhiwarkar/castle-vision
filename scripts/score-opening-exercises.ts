/**
 * Scores the exercises of the course Opening Principles: Foundation offline
 * (docs/plans/opening-principles-course.md, "Judging exercises").
 *
 *   npm run data:opening-exercises
 *
 * Reads the hand-chosen exercise sets in scripts/data/opening-principles/<set>.json (each
 * position given by its moves from the start or a FEN, the rules it is about and its source),
 * has Stockfish score every legal move, and checks with the app's own judge that each exercise
 * has a right answer: a move that follows its rule within half a pawn of the best. Writes the
 * pool to public/data/opening-principles/exercises.v1.json, and next to it a provenance log
 * per set (sources, engine, depth, date). Scores are cached in .cache/opening-exercise-scores.json,
 * so an unchanged position is not searched again.
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'
import { z } from 'zod'
import { scoreAllMoves } from './lib/scoreMoves.ts'
import { startStockfish, type LocalEngine } from './lib/stockfish.ts'

const SPECS = resolve(process.env['OPENING_SPECS'] ?? 'scripts/data/opening-principles')
/**
 * `REPORT_ONLY=1`: score and judge candidate sets (from `OPENING_SPECS`) without writing the pool,
 * listing each position's right and playable moves in .cache/opening-exercise-report.json, for
 * choosing exercises by hand.
 */
const REPORT_ONLY = process.env['REPORT_ONLY'] === '1'
const REPORT = resolve('.cache/opening-exercise-report.json')
const OUTPUT_DIR = resolve('public/data/opening-principles')
const OUTPUT = join(OUTPUT_DIR, 'exercises.v1.json')
const CACHE = resolve('.cache/opening-exercise-scores.json')
const GAME_FILE = resolve('.cache/lichess-2015-01.sha256')
const DEPTH = 13
const ENGINES = 6
const ENGINE = `Stockfish 19 lite (stockfish.js), every legal move, the position after it searched to depth ${DEPTH}`

const specSchema = z.object({
  set: z.string().min(1),
  title: z.string(),
  exercises: z.array(
    z
      .object({
        id: z.string().min(1),
        /** The moves from the start (SAN, spaces between), or a FEN. */
        moves: z.string().optional(),
        fen: z.string().optional(),
        /** With a FEN: the move that led to it (UCI), shown on the board. */
        lastMove: z.string().optional(),
        principles: z.array(z.string()).min(1),
        source: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('game'), url: z.string().url() }),
          z.object({ kind: z.literal('puzzle'), id: z.string().min(1) }),
          z.object({ kind: z.literal('set-up') }),
        ]),
        /** Why it was chosen, for the person choosing; not shown in the app. */
        note: z.string().optional(),
      })
      .refine((exercise) => (exercise.moves === undefined) !== (exercise.fen === undefined), {
        message: 'give either moves or a fen',
      }),
  ),
})

interface Judge {
  judgeExercise(
    exercise: { fen: string; principles: readonly string[]; scores: Record<string, number> },
    uci: string,
  ): {
    kind: string
  }
  rightMoves(exercise: {
    fen: string
    principles: readonly string[]
    scores: Record<string, number>
  }): string[]
}

function position(spec: { moves?: string; fen?: string; lastMove?: string }): {
  fen: string
  lastMove?: string
} {
  if (spec.fen) return { fen: spec.fen, ...(spec.lastMove ? { lastMove: spec.lastMove } : {}) }
  const chess = new Chess()
  let lastMove: string | undefined
  for (const san of (spec.moves ?? '').split(/\s+/).filter(Boolean)) lastMove = chess.move(san).lan
  return { fen: chess.fen(), ...(lastMove ? { lastMove } : {}) }
}

const sanOf = (fen: string, uci: string) =>
  new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined })
    .san

async function main(): Promise<void> {
  const files = (await readdir(SPECS)).filter((name) => name.endsWith('.json')).toSorted()
  const sets = await Promise.all(
    files.map(async (name) => specSchema.parse(JSON.parse(await readFile(join(SPECS, name), 'utf8')))),
  )
  const cache: Record<string, Record<string, number>> = existsSync(CACHE)
    ? (JSON.parse(await readFile(CACHE, 'utf8')) as Record<string, Record<string, number>>)
    : {}
  const gameFile = existsSync(GAME_FILE) ? (await readFile(GAME_FILE, 'utf8')).trim() : null

  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  })
  const engines: LocalEngine[] = []
  try {
    const judge = (await server.ssrLoadModule('/src/features/principles/judge.ts')) as Judge
    const all = sets.flatMap((set) =>
      set.exercises.map((spec) => ({ set: set.set, spec, ...position(spec) })),
    )
    const ids = new Set<string>()
    for (const { spec } of all) {
      if (ids.has(spec.id)) throw new Error(`Exercise id ${spec.id} is used twice`)
      ids.add(spec.id)
    }

    const toScore = [...new Set(all.map(({ fen }) => fen))].filter((fen) => !cache[`${DEPTH}|${fen}`])
    engines.push(
      ...(await Promise.all(Array.from({ length: Math.min(ENGINES, toScore.length) }, startStockfish))),
    )
    await Promise.all(
      engines.map(async (engine) => {
        for (let fen = toScore.shift(); fen; fen = toScore.shift()) {
          // Each engine takes the next position when it is free.
          // oxlint-disable-next-line no-await-in-loop
          cache[`${DEPTH}|${fen}`] = await scoreAllMoves(engine, fen, DEPTH)
          console.log(`  scored ${fen}`)
        }
      }),
    )
    await writeFile(CACHE, JSON.stringify(cache))

    let problems = 0
    const report: unknown[] = []
    // oxlint-disable-next-line oxc/no-map-spread -- a new record per item, built once
    const exercises = all.map(({ set, spec, fen, lastMove }) => {
      const scores = cache[`${DEPTH}|${fen}`] ?? {}
      const exercise = {
        id: spec.id,
        set,
        fen,
        ...(lastMove ? { lastMove } : {}),
        principles: spec.principles,
        scores,
        source: spec.source,
      }
      const right = judge.rightMoves(exercise)
      const best = Object.entries(scores).toSorted(([, a], [, b]) => b - a)[0]
      const playable = Object.keys(scores).filter(
        (uci) => judge.judgeExercise(exercise, uci).kind === 'playable',
      )
      console.log(
        `${spec.id}: best ${best ? `${sanOf(fen, best[0])} (${best[1]})` : '–'}; right ${right.map((uci) => sanOf(fen, uci)).join(', ') || 'NONE'}; playable ${playable.length} of ${Object.keys(scores).length}`,
      )
      if (right.length === 0) problems += 1
      report.push({
        id: spec.id,
        set,
        fen,
        best: best ? { san: sanOf(fen, best[0]), score: best[1] } : null,
        right: right.map((uci) => sanOf(fen, uci)),
        playable: playable.length,
        legal: Object.keys(scores).length,
      })
      return exercise
    })
    if (REPORT_ONLY) {
      await writeFile(
        REPORT,
        `${JSON.stringify(report, null, 2)}
`,
      )
      console.log(`Report written to ${REPORT}`)
      return
    }
    if (problems > 0)
      throw new Error(`${problems} exercise(s) have no right move; fix the set before writing it.`)

    await mkdir(OUTPUT_DIR, { recursive: true })
    await writeFile(OUTPUT, `${JSON.stringify({ version: 1, engine: ENGINE, exercises })}\n`)
    const date = new Date().toISOString().slice(0, 10)
    for (const set of sets) {
      // oxlint-disable-next-line no-await-in-loop -- one small file per set
      await writeFile(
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
              principles: spec.principles,
              position: position(spec).fen,
            })),
          },
          null,
          2,
        )}\n`,
      )
    }
    console.log(`${exercises.length} exercises written to ${OUTPUT}`)
  } finally {
    for (const engine of engines) engine.quit()
    await server.close()
  }
}

await main()
