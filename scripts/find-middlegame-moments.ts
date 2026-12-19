/**
 * Finds real-game moments for the course Middlegame: Foundation
 * (docs/plans/middlegame-course.md, "Positions and puzzles").
 *
 *   npm run data:middlegame-moments [-- path/to/lichess_db_standard_rated_YYYY-MM.pgn.zst]
 *
 * Streams a Lichess monthly database (CC0; by default January 2015 in .cache/), keeps rated blitz,
 * rapid and classical games between two 800–1400 players, samples middlegame positions, and has
 * Stockfish look for moments where one move clearly stood out and the player chose another. A
 * second, deeper search confirms each one. The app's idea facts say what the best move does, which
 * sorts the moments by part of the course. Writes them to .cache/middlegame-moments.json for
 * choosing by hand, and the counts to public/data/middlegame/moments.provenance.json. Player names
 * are never written: a game is cited by its Lichess link only. `MOMENTS_RUN=2 SAMPLE=48000` draws a
 * further, independent sample, kept in its own files, when the chapters need more positions.
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'
import { playedAtLevel, readPgnGames, sanMoves } from './lib/endgameExamples.ts'
import { COURSE_PARTS, isMoment, partsOf, type CoursePart } from './lib/middlegameMoments.ts'
import { startStockfish, type EngineLine, type LocalEngine } from './lib/stockfish.ts'
import { zstdLines } from './lib/zstd.ts'

const INPUT = resolve(process.argv[2] ?? '.cache/lichess_db_standard_rated_2015-01.pgn.zst')
const RUN = Number(process.env['MOMENTS_RUN'] ?? 1)
const SUFFIX = RUN === 1 ? '' : `-${RUN}`
const OUTPUT = resolve(`.cache/middlegame-moments${SUFFIX}.json`)
const PROVENANCE = resolve(`public/data/middlegame/moments${SUFFIX}.provenance.json`)
const MIN_RATING = 800
const MAX_RATING = 1400
/** The middlegame: after the first 10 moves each, until move 40. */
const FIRST_PLY = 20
const LAST_PLY = 80
/** At least this much material on the board, so endings stay out (both sides, pawns counted). */
const MIN_MATERIAL = 30
const POSITIONS_PER_GAME = 2
const SAMPLE = Number(process.env['SAMPLE'] ?? 16_000)
const SCAN_DEPTH = 10
const CONFIRM_DEPTH = 14
const ENGINES = 8
const SEED = 0x6d6f6d65 + RUN - 1 // "mome"
/** For a quick trial: stop after this many games (`MAX_GAMES=20000 npm run …`). */
const MAX_GAMES = Number(process.env['MAX_GAMES'] ?? Infinity)

interface Ideas {
  ideaFacts(
    fen: string,
    move: { from: string; to: string; promotion?: string },
  ): {
    tags: ReadonlySet<string>
  } | null
}

interface Candidate {
  game: string
  event: string
  ratings: [white: number, black: number]
  ply: number
  fen: string
  /** The move that led here (UCI), and the move the player chose. */
  lastMove: string
  played: string
  playedSan: string
}

interface Moment extends Candidate {
  best: string
  bestSan: string
  bestScore: number
  secondScore: number
  playedScore: number
  tags: string[]
  parts: CoursePart[]
}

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

const scoreOf = (line: EngineLine | undefined): number => {
  if (!line) return 0
  if (line.mate !== null) return line.mate > 0 ? 10_000 - line.mate : -10_000 - line.mate
  return line.cp ?? 0
}

const uciMove = (uci: string) => ({
  from: uci.slice(0, 2),
  to: uci.slice(2, 4),
  ...(uci.length > 4 ? { promotion: uci.slice(4) } : {}),
})

const VALUES: Readonly<Record<string, number>> = { q: 9, r: 5, b: 3, n: 3, p: 1 }
const material = (fen: string): number =>
  [...(fen.split(' ')[0] ?? '')].reduce((sum, char) => sum + (VALUES[char.toLowerCase()] ?? 0), 0)

/** The moves that lie ahead of the position a searched score belongs to. */
async function confirm(engine: LocalEngine, ideas: Ideas, item: Candidate): Promise<Moment | null> {
  const quick = await engine.analyse(item.fen, { depth: SCAN_DEPTH, multiPv: 2 })
  const [first, second] = quick
  if (!first || !second) return null
  const scan = { best: scoreOf(first), second: scoreOf(second), playedBest: first.move === item.played }
  if (!isMoment(scan)) return null

  const deep = await engine.analyse(item.fen, { depth: CONFIRM_DEPTH, multiPv: 2 })
  const [top, next] = deep
  if (!top || !next) return null
  const scores = { best: scoreOf(top), second: scoreOf(next), playedBest: top.move === item.played }
  if (!isMoment(scores)) return null
  const after = new Chess(item.fen)
  after.move(uciMove(item.played))
  const [reply] = after.isGameOver()
    ? []
    : await engine.analyse(after.fen(), { depth: CONFIRM_DEPTH, multiPv: 1 })
  const playedScore = after.isCheckmate() ? 10_000 : after.isGameOver() ? 0 : -scoreOf(reply)
  const facts = ideas.ideaFacts(item.fen, uciMove(top.move))
  if (!facts) return null
  const parts = partsOf(facts.tags, scores)
  if (parts.length === 0) return null
  return {
    ...item,
    best: top.move,
    bestSan: new Chess(item.fen).move(uciMove(top.move)).san,
    bestScore: scores.best,
    secondScore: scores.second,
    playedScore,
    tags: [...facts.tags],
    parts,
  }
}

async function main(): Promise<void> {
  if (!existsSync(INPUT)) throw new Error(`No game file at ${INPUT}.`)
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  })
  const engines: LocalEngine[] = []
  try {
    const ideas = (await server.ssrLoadModule('/src/features/middlegame/ideas.ts')) as Ideas
    const input = await readFile(INPUT)
    const sha256 = createHash('sha256').update(input).digest('hex')
    const rng = mulberry32(SEED)
    const sample: Candidate[] = []
    let seen = 0
    let games = 0
    let atLevel = 0

    for await (const game of readPgnGames(zstdLines(input))) {
      games += 1
      if (games > MAX_GAMES) break
      if (games % 200_000 === 0) console.log(`  ${games} games read, ${atLevel} at level`)
      if (!playedAtLevel(game.headers, MIN_RATING, MAX_RATING)) continue
      atLevel += 1
      const sans = sanMoves(game.movetext)
      if (sans.length <= FIRST_PLY + 2) continue
      const last = Math.min(sans.length - 1, LAST_PLY)
      const chosen = new Set(
        Array.from({ length: POSITIONS_PER_GAME }, () => FIRST_PLY + Math.floor(rng() * (last - FIRST_PLY))),
      )
      const chess = new Chess()
      let lastMove = ''
      try {
        for (let ply = 0; ply <= last; ply += 1) {
          const san = sans[ply] ?? ''
          if (chosen.has(ply) && !chess.inCheck() && material(chess.fen()) >= MIN_MATERIAL) {
            const fen = chess.fen()
            const move = chess.move(san)
            const item: Candidate = {
              game: game.headers['Site'] ?? '',
              event: game.headers['Event'] ?? '',
              ratings: [Number(game.headers['WhiteElo']), Number(game.headers['BlackElo'])],
              ply,
              fen,
              lastMove,
              played: move.lan,
              playedSan: move.san,
            }
            seen += 1
            if (sample.length < SAMPLE) sample.push(item)
            else {
              const slot = Math.floor(rng() * seen)
              if (slot < SAMPLE) sample[slot] = item
            }
            lastMove = move.lan
          } else {
            lastMove = chess.move(san).lan
          }
        }
      } catch {
        // A game with an unreadable move is simply left out from there on.
      }
    }
    console.log(`${games} games, ${atLevel} between two ${MIN_RATING}–${MAX_RATING} players`)
    console.log(`${seen} positions seen, ${sample.length} sampled`)

    engines.push(...(await Promise.all(Array.from({ length: ENGINES }, startStockfish))))
    const queue = [...sample]
    const moments: Moment[] = []
    let done = 0
    await Promise.all(
      engines.map(async (engine) => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          // Each engine works through the shared queue one position at a time.
          // oxlint-disable-next-line no-await-in-loop
          const moment = await confirm(engine, ideas, next)
          if (moment) moments.push(moment)
          done += 1
          if (done % 1000 === 0) console.log(`  ${done} positions searched, ${moments.length} moments`)
        }
      }),
    )

    const byPart = Object.fromEntries(
      COURSE_PARTS.map((part) => [part, moments.filter((moment) => moment.parts.includes(part)).length]),
    )
    const byTag: Record<string, number> = {}
    for (const moment of moments) for (const tag of moment.tags) byTag[tag] = (byTag[tag] ?? 0) + 1
    const provenance = {
      source: basename(INPUT),
      sha256,
      licence: 'CC0 (database.lichess.org)',
      filter: `rated blitz, rapid and classical, both players ${MIN_RATING}–${MAX_RATING}, plies ${FIRST_PLY}–${LAST_PLY}, ${POSITIONS_PER_GAME} positions per game`,
      engine: `Stockfish 19 lite (stockfish.js), scan depth ${SCAN_DEPTH}, confirmed at depth ${CONFIRM_DEPTH}, MultiPV 2`,
      seed: SEED,
      date: new Date().toISOString().slice(0, 10),
      games,
      atLevel,
      positionsSeen: seen,
      positionsSearched: sample.length,
      moments: moments.length,
      byPart,
      byTag,
    }
    await mkdir(resolve('public/data/middlegame'), { recursive: true })
    await writeFile(PROVENANCE, `${JSON.stringify(provenance, null, 2)}\n`)
    await writeFile(OUTPUT, `${JSON.stringify({ provenance, moments }, null, 2)}\n`)
    console.log(JSON.stringify(provenance, null, 2))
  } finally {
    for (const engine of engines) engine.quit()
    await server.close()
  }
}

await main()
