/**
 * Finds model games for The Vienna Game (docs/plans/vienna-course.md, "Extras").
 *
 *   npm run data:vienna-games [-- path/to/lichess_db_standard_rated_YYYY-MM.pgn.zst]
 *
 * Streams a Lichess monthly database (CC0; by default January 2015 in .cache/) and keeps rated
 * blitz and classical White wins in which White plays the course's moves for a while and never
 * leaves them while the course has a move (the ratings and lengths per section are in
 * ./lib/viennaGames.ts: `E5_FILTER` against 1...e5, `OTHER_FILTER` elsewhere). Stockfish then
 * scores every position after the book; games where a White move lost more than 1.2 pawns are
 * dropped. The rest, cleanest first, go to .cache/vienna-games.json for choosing by hand, and the
 * counts to scripts/data/vienna/model-games.provenance.json. Player names are never written: a
 * game is cited by its Lichess link only.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { Chess } from 'chess.js'
import { format } from 'prettier'
import { createServer } from 'vite'
import { readPgnGames, sanMoves } from './lib/endgameExamples.ts'
import { scoreOfLine } from './lib/scoreMoves.ts'
import { startStockfish, type LocalEngine } from './lib/stockfish.ts'
import {
  followBook,
  E5_FILTER,
  isCandidate,
  isClean,
  MAX_LOSS_CP,
  meanLoss,
  OTHER_FILTER,
  whiteLosses,
  type Book,
  type BookFollow,
} from './lib/viennaGames.ts'
import { zstdLines } from './lib/zstd.ts'

const INPUT = resolve(process.argv[2] ?? '.cache/lichess_db_standard_rated_2015-01.pgn.zst')
const OUTPUT = resolve('.cache/vienna-games.json')
const PROVENANCE = resolve('scripts/data/vienna/model-games.provenance.json')
const DEPTH = 12
const ENGINES = 8
/** Engine checks per section, longest book first. */
const CHECKS_PER_SECTION = 250
const KEEP_PER_SECTION = 40

/** The parts of the app's modules this script relies on (loaded through Vite). */
interface Card {
  positionKey: string
  san: string
  side: 'white' | 'black'
  chapterId: string
}
interface AppModules {
  findCourse: (id: string) => unknown
  compileCourse: (course: unknown) => { cards: readonly Card[] }
}

type Section = 'e5' | 'other'

interface Candidate {
  site: string
  event: string
  ratings: [white: number, black: number]
  sans: string[]
  follow: BookFollow
  section: Section
}

interface ModelGame extends Omit<Candidate, 'follow'> {
  bookPlies: number
  chapterId: string | null
  meanLoss: number
  maxLoss: number
  /** White's score at the end, in centipawns (10,000 for mate). */
  final: number
}

/** Side-to-move scores of every position from ply `from` to the end. */
async function scoresFrom(engine: LocalEngine, sans: readonly string[], from: number): Promise<number[]> {
  const chess = new Chess()
  for (const san of sans.slice(0, from)) chess.move(san)
  const scores: number[] = []
  for (let ply = from; ; ply++) {
    if (chess.isCheckmate()) scores.push(-10_000)
    else if (chess.isGameOver()) scores.push(0)
    else {
      // oxlint-disable-next-line no-await-in-loop -- one engine, one search at a time
      const [line] = await engine.analyse(chess.fen(), { depth: DEPTH, multiPv: 1 })
      scores.push(line ? scoreOfLine(line) : 0)
    }
    const san = sans[ply]
    if (san === undefined) return scores
    chess.move(san)
  }
}

async function judge(engine: LocalEngine, item: Candidate): Promise<ModelGame | null> {
  const { follow, ...rest } = item
  const scores = await scoresFrom(engine, item.sans, follow.plies)
  const losses = whiteLosses(scores, follow.plies)
  if (!isClean(losses)) return null
  const last = scores.at(-1) ?? 0
  const final = item.sans.length % 2 === 0 ? last : -last
  return {
    ...rest,
    bookPlies: follow.plies,
    chapterId: follow.chapterId,
    meanLoss: Math.round(meanLoss(losses)),
    maxLoss: Math.max(0, ...losses),
    final,
  }
}

async function main() {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  })
  const engines: LocalEngine[] = []
  try {
    const courses = (await server.ssrLoadModule('/src/features/openings/courses/index.ts')) as Pick<
      AppModules,
      'findCourse'
    >
    const repertoire = (await server.ssrLoadModule('/src/features/openings/repertoire.ts')) as Pick<
      AppModules,
      'compileCourse'
    >
    const { cards } = repertoire.compileCourse(courses.findCourse('vienna'))
    const book: Book = new Map(
      cards
        .filter((card) => card.side === 'white')
        .map((card) => [card.positionKey, { san: card.san, chapterId: card.chapterId }]),
    )
    console.log(`${book.size} positions where the course has White's move`)

    const input = await readFile(INPUT)
    const sha256 = createHash('sha256').update(input).digest('hex')
    let games = 0
    const found: Candidate[] = []
    for await (const game of readPgnGames(zstdLines(input))) {
      games += 1
      if (games % 200_000 === 0) console.log(`  ${games} games read, ${found.length} candidates`)
      const { headers } = game
      if (headers['Result'] !== '1-0' || !game.movetext.startsWith('1. e4 ')) continue
      const sans = sanMoves(game.movetext)
      const follow = followBook(sans, book)
      if (!isCandidate(headers, sans.length, follow, sans[1] === 'e5' ? E5_FILTER : OTHER_FILTER)) continue
      found.push({
        site: headers['Site'] ?? '',
        event: headers['Event'] ?? '',
        ratings: [Number(headers['WhiteElo']), Number(headers['BlackElo'])],
        sans,
        follow,
        section: sans[1] === 'e5' ? 'e5' : 'other',
      })
    }
    console.log(`${games} games read; ${found.length} candidates`)

    const queue = (['e5', 'other'] as const).flatMap((section) =>
      found
        .filter((item) => item.section === section)
        .toSorted((a, b) => b.follow.plies - a.follow.plies || a.sans.length - b.sans.length)
        .slice(0, CHECKS_PER_SECTION),
    )
    engines.push(...(await Promise.all(Array.from({ length: ENGINES }, startStockfish))))
    const kept: ModelGame[] = []
    let checked = 0
    await Promise.all(
      engines.map(async (engine) => {
        for (let item = queue.shift(); item; item = queue.shift()) {
          // oxlint-disable-next-line no-await-in-loop -- each engine works through the queue in turn
          const model = await judge(engine, item)
          checked += 1
          if (model) kept.push(model)
          if (checked % 25 === 0) console.log(`  ${checked} checked, ${kept.length} clean`)
        }
      }),
    )

    const best = (['e5', 'other'] as const).flatMap((section) =>
      kept
        .filter((game) => game.section === section)
        .toSorted((a, b) => a.meanLoss - b.meanLoss || a.sans.length - b.sans.length)
        .slice(0, KEEP_PER_SECTION),
    )
    await writeFile(OUTPUT, `${JSON.stringify(best, null, 1)}\n`)
    await mkdir(resolve(PROVENANCE, '..'), { recursive: true })
    await writeFile(
      PROVENANCE,
      // Formatted as Prettier would, so the checked-in log passes `npm run check`.
      await format(
        JSON.stringify({
          source: { file: basename(INPUT), sha256, licence: 'CC0 (database.lichess.org)' },
          filters: {
            speeds: 'rated blitz, rapid or classical',
            result: 'White won on the board (Termination Normal)',
            e5: E5_FILTER,
            other: OTHER_FILTER,
            engine: `Stockfish lite, depth ${DEPTH}; no White move after the book loses more than ${MAX_LOSS_CP} centipawns`,
          },
          counts: {
            games,
            candidates: {
              e5: found.filter((g) => g.section === 'e5').length,
              other: found.filter((g) => g.section === 'other').length,
            },
            checked,
            clean: {
              e5: kept.filter((g) => g.section === 'e5').length,
              other: kept.filter((g) => g.section === 'other').length,
            },
          },
        }),
        { parser: 'json' },
      ),
    )
    console.log(`Kept ${best.length} games in ${OUTPUT}`)
  } finally {
    for (const engine of engines) engine.quit()
    await server.close()
  }
}

await main()
