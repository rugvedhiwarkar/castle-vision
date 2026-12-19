/**
 * Finds real games for the endgame course's "how players at your level go wrong" examples.
 *
 *   npm run data:endgame-examples [-- path/to/lichess_db_standard_rated_YYYY-MM.pgn.zst]
 *
 * Streams a Lichess monthly database (CC0, from database.lichess.org; by default January 2015
 * in .cache/), keeps rated blitz, rapid and classical games between two 800–1300 players that
 * reached one of the course's endings (queens, rooks and pawns, five pieces at most), and finds
 * the first move in that ending that threw the result away, as the local Syzygy tables
 * (`npm run data:tablebase`) judge it. Writes the candidates to .cache/endgame-examples.json for
 * choosing lesson examples by hand. Player names are never written: a chosen game is cited by
 * its Lichess link only.
 *
 * (The games behind the puzzle dump don't serve: Lichess makes puzzles from games between
 * stronger players, none of them with both players under 1400.)
 */
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'
import {
  isCourseMaterial,
  materialKey,
  outcomeOf,
  playedAtLevel,
  readPgnGames,
  sanMoves,
  throwsAway,
  type Outcome,
  type PgnGame,
} from './lib/endgameExamples.ts'
import { zstdLines } from './lib/zstd.ts'

const INPUT = resolve(process.argv[2] ?? '.cache/lichess_db_standard_rated_2015-01.pgn.zst')
const TABLES = resolve('.cache/syzygy')
const OUTPUT = resolve('.cache/endgame-examples.json')
const MIN_RATING = 800
const MAX_RATING = 1300
/** Five pieces are left only after 27 captures, so games with fewer are not replayed. */
const MIN_CAPTURES = 27
/** Moves of the game shown after the mistake, to see how it was punished. */
const AFTERMATH_PLIES = 8

/** The parts of the app's tablebase reader this script uses (loaded through Vite). */
interface MoveAnalysis {
  uci: string
  san: string
  wdl: number | null
  stalemate: boolean
}
interface Prober {
  analyse(fen: string): Promise<{ wdl: number; moves: MoveAnalysis[] } | null>
}

interface Example {
  game: string
  event: string
  ratings: [white: number, black: number]
  result: string
  material: string
  fen: string
  /** The move that threw the result away, and what it threw away. */
  mistake: string
  before: Outcome
  after: Outcome
  stalemate: boolean
  /** Moves that would have kept the result. */
  better: string[]
  /** How the game went on. */
  aftermath: string[]
  moveNumber: number
}

const pieceCount = (fen: string) => (fen.split(' ')[0] ?? '').replace(/[^a-zA-Z]/g, '').length

/** The first move of the game's course ending that threw the result away, if any. */
async function firstMistake(prober: Prober, game: PgnGame): Promise<Example | null> {
  const moves = sanMoves(game.movetext)
  if (moves.filter((san) => san.includes('x')).length < MIN_CAPTURES) return null
  const chess = new Chess()
  for (const [index, san] of moves.entries()) {
    const fen = chess.fen()
    let uci: string
    try {
      uci = chess.move(san).lan
    } catch {
      return null
    }
    if (pieceCount(fen) > 5 || !isCourseMaterial(materialKey(fen))) continue
    // Positions are judged one at a time: each depends on the game reaching it.
    // oxlint-disable-next-line no-await-in-loop -- the tables answer in about a millisecond
    const analysis = await prober.analyse(fen)
    const played = analysis?.moves.find((move) => move.uci === uci)
    if (!analysis || !played || played.wdl === null) continue
    const before = outcomeOf(analysis.wdl)
    const after = outcomeOf(played.wdl)
    if (!throwsAway(before, after)) continue
    return {
      game: game.headers['Site'] ?? '',
      event: game.headers['Event'] ?? '',
      ratings: [Number(game.headers['WhiteElo']), Number(game.headers['BlackElo'])],
      result: game.headers['Result'] ?? '',
      material: materialKey(fen),
      fen,
      mistake: played.san,
      before,
      after,
      stalemate: played.stalemate,
      better: analysis.moves
        .filter((move) => move.wdl !== null && outcomeOf(move.wdl) === before)
        .map((move) => move.san),
      aftermath: moves.slice(index + 1, index + 1 + AFTERMATH_PLIES),
      moveNumber: new Chess(fen).moveNumber(),
    }
  }
  return null
}

async function main(): Promise<void> {
  if (!existsSync(INPUT)) throw new Error(`No game file at ${INPUT}.`)
  if (!existsSync(TABLES)) throw new Error(`No tables at ${TABLES}: run npm run data:tablebase first.`)

  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  try {
    const { createSyzygyProber } = (await server.ssrLoadModule('/src/lib/chess/syzygy/probe.ts')) as {
      createSyzygyProber: (load: (file: string) => Promise<Uint8Array | null>) => Prober
    }
    const prober = createSyzygyProber(async (file) => {
      const path = join(TABLES, file)
      return existsSync(path) ? new Uint8Array(await readFile(path)) : null
    })

    // Lichess writes seekable zstd, which Node's stream decoder rejects; frames are read one by one.
    const lines = zstdLines(await readFile(INPUT))
    const examples: Example[] = []
    let games = 0
    let atLevel = 0
    for await (const game of readPgnGames(lines)) {
      games += 1
      if (games % 100_000 === 0)
        console.log(`  ${games} games read, ${atLevel} at level, ${examples.length} examples`)
      if (!playedAtLevel(game.headers, MIN_RATING, MAX_RATING)) continue
      atLevel += 1
      // oxlint-disable-next-line no-await-in-loop -- games stream in one at a time
      const example = await firstMistake(prober, game)
      if (example) examples.push(example)
    }
    await writeFile(OUTPUT, `${JSON.stringify(examples, null, 2)}\n`)

    console.log(`${games} games, ${atLevel} between two ${MIN_RATING}–${MAX_RATING} players`)
    const tally = new Map<string, number>()
    for (const { material, before, after, stalemate } of examples) {
      const key = `${material}: ${before} thrown to ${after}${stalemate ? ' (stalemate)' : ''}`
      tally.set(key, (tally.get(key) ?? 0) + 1)
    }
    for (const [key, count] of [...tally].toSorted((a, b) => b[1] - a[1])) console.log(`  ${count}\t${key}`)
    console.log(`${examples.length} examples written to ${OUTPUT}`)
  } finally {
    await server.close()
  }
}

await main()
