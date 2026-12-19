/**
 * Finds real-game moments for the course Opening Principles: Advanced
 * (docs/plans/opening-principles-advanced-course.md, "Inside a chapter").
 *
 *   npm run data:advanced-moments [-- path/to/lichess_db_standard_rated_YYYY-MM.pgn.zst]
 *
 * Streams a Lichess monthly database (CC0; by default January 2015 in .cache/), keeps rated blitz,
 * rapid and classical games between two 1200–1800 players, samples positions from the opening
 * (moves 3 to 15), and has Stockfish look for moments where the player's move gave away a good
 * part of what the position offered. A deeper search confirms each one and counts how many moves
 * stay within a third of a pawn of the best, so that precise positions can become exercises. The
 * app's move facts (opening rules and middlegame ideas) and a few facts about the position
 * (development, the centre, material) are kept with each moment for choosing by hand, per chapter.
 * Writes them to .cache/advanced-moments.json and the counts to
 * public/data/opening-principles/advanced-moments.provenance.json. Player names are never written:
 * a game is cited by its Lichess link only.
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'
import { playedAtLevel, readPgnGames, sanMoves } from './lib/endgameExamples.ts'
import { scoreOfLine } from './lib/scoreMoves.ts'
import { startStockfish, type LocalEngine } from './lib/stockfish.ts'
import { zstdLines } from './lib/zstd.ts'

const INPUT = resolve(process.argv[2] ?? '.cache/lichess_db_standard_rated_2015-01.pgn.zst')
const OUTPUT = resolve('.cache/advanced-moments.json')
const PROVENANCE = resolve('public/data/opening-principles/advanced-moments.provenance.json')
const MIN_RATING = 1200
const MAX_RATING = 1800
/** The opening: from Black's third move to White's fifteenth. */
const FIRST_PLY = 5
const LAST_PLY = 28
const POSITIONS_PER_GAME = 3
const SAMPLE = Number(process.env['SAMPLE'] ?? 36_000)
const SCAN_DEPTH = 10
const CONFIRM_DEPTH = 14
const MULTI_PV = 4
const ENGINES = Number(process.env['ENGINES'] ?? 10)
const SEED = 0x61647661 // "adva"
/** The least a move must give away to count as a moment. */
const MIN_LOSS_CP = 100
/** Positions already won or lost teach little about the opening. */
const MAX_BEST_CP = 400
const MIN_BEST_CP = -200
/** Moves within this of the best count as good answers (the course's tolerance). */
const TOLERANCE_CP = 33
const MAX_GAMES = Number(process.env['MAX_GAMES'] ?? Infinity)

type Tags = ReadonlySet<string>
interface Modules {
  classifyMove(fen: string, move: Uci): { tags: Tags; captured: number } | null
  development(fen: string, color: 'white' | 'black'): { minorsOut: number; castled: boolean }
  ideaFacts(fen: string, move: Uci): { tags: Tags } | null
  seededRng(seed: number): () => number
}
interface Uci {
  from: string
  to: string
  promotion?: string
}

interface Candidate {
  game: string
  event: string
  eco: string
  opening: string
  result: string
  ratings: [white: number, black: number]
  ply: number
  fen: string
  /** The moves from the start (SAN), for finding the line in the explorer. */
  moves: string[]
  lastMove: string
  played: string
  playedSan: string
}

interface Moment extends Candidate {
  best: string
  bestSan: string
  bestScore: number
  playedScore: number
  /** How many of the best lines stay within the tolerance (the best included; at most MultiPV). */
  good: number
  /** The other good moves (SAN). */
  goodSans: string[]
  bestTags: string[]
  playedTags: string[]
  /** Knights and bishops out plus one for castling, the mover's minus the opponent's. */
  developmentLead: number
  /** Pawns left on the d- and e-files, both sides. */
  centrePawns: number
  /** Whether a white pawn stands right in front of a black one on the d- or e-file. */
  lockedCentre: boolean
  /** Material, the mover's minus the opponent's, in pawns. */
  material: number
}

const uciMove = (uci: string): Uci => ({
  from: uci.slice(0, 2),
  to: uci.slice(2, 4),
  ...(uci.length > 4 ? { promotion: uci.slice(4) } : {}),
})

const VALUES: Readonly<Record<string, number>> = { q: 9, r: 5, b: 3, n: 3, p: 1 }

function materialBalance(fen: string, white: boolean): number {
  let balance = 0
  for (const char of fen.split(' ')[0] ?? '') {
    const value = VALUES[char.toLowerCase()] ?? 0
    const isWhite = char !== char.toLowerCase()
    balance += isWhite === white ? value : -value
  }
  return balance
}

function centreFacts(fen: string): { centrePawns: number; lockedCentre: boolean } {
  const board = new Chess(fen)
  let centrePawns = 0
  let lockedCentre = false
  for (const file of ['d', 'e'] as const) {
    for (let rank = 1; rank <= 8; rank += 1) {
      const piece = board.get(`${file}${rank}` as never)
      if (piece?.type !== 'p') continue
      centrePawns += 1
      const ahead = board.get(`${file}${rank + 1}` as never)
      if (piece.color === 'w' && ahead?.type === 'p' && ahead.color === 'b') lockedCentre = true
    }
  }
  return { centrePawns, lockedCentre }
}

async function confirm(engine: LocalEngine, modules: Modules, item: Candidate): Promise<Moment | null> {
  const quick = await engine.analyse(item.fen, { depth: SCAN_DEPTH, multiPv: 1 })
  const [first] = quick
  if (!first || first.move === item.played) return null
  const after = new Chess(item.fen)
  after.move(uciMove(item.played))
  if (after.isGameOver()) return null
  const [quickReply] = await engine.analyse(after.fen(), { depth: SCAN_DEPTH, multiPv: 1 })
  const quickLoss = scoreOfLine(first) + (quickReply ? scoreOfLine(quickReply) : 0)
  if (quickLoss < MIN_LOSS_CP * 0.7) return null

  const deep = await engine.analyse(item.fen, { depth: CONFIRM_DEPTH, multiPv: MULTI_PV })
  const [top] = deep
  if (!top || top.move === item.played) return null
  const bestScore = scoreOfLine(top)
  if (bestScore > MAX_BEST_CP || bestScore < MIN_BEST_CP) return null
  const [reply] = await engine.analyse(after.fen(), { depth: CONFIRM_DEPTH, multiPv: 1 })
  const playedScore = reply ? -scoreOfLine(reply) : 0
  if (bestScore - playedScore < MIN_LOSS_CP) return null

  const goodLines = deep.filter((line) => bestScore - scoreOfLine(line) <= TOLERANCE_CP)
  const sanOf = (uci: string) => new Chess(item.fen).move(uciMove(uci)).san
  const mover = item.fen.split(' ')[1] === 'w' ? 'white' : 'black'
  const opponent = mover === 'white' ? 'black' : 'white'
  const developed = (color: 'white' | 'black') => {
    const facts = modules.development(item.fen, color)
    return facts.minorsOut + (facts.castled ? 1 : 0)
  }
  const tagsOf = (uci: string) => [
    ...(modules.classifyMove(item.fen, uciMove(uci))?.tags ?? []),
    ...(modules.ideaFacts(item.fen, uciMove(uci))?.tags ?? []),
  ]
  return {
    ...item,
    best: top.move,
    bestSan: sanOf(top.move),
    bestScore,
    playedScore,
    good: goodLines.length,
    goodSans: goodLines.slice(1).map((line) => sanOf(line.move)),
    bestTags: [...new Set(tagsOf(top.move))],
    playedTags: [...new Set(tagsOf(item.played))],
    developmentLead: developed(mover) - developed(opponent),
    ...centreFacts(item.fen),
    material: materialBalance(item.fen, mover === 'white'),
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
    const modules = {
      ...(await server.ssrLoadModule('/src/features/principles/rules.ts')),
      ...(await server.ssrLoadModule('/src/features/middlegame/ideas.ts')),
      ...(await server.ssrLoadModule('/src/lib/random.ts')),
    } as Modules
    const input = await readFile(INPUT)
    const sha256 = createHash('sha256').update(input).digest('hex')
    const rng = modules.seededRng(SEED)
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
      if (sans.length <= FIRST_PLY + 4) continue
      const last = Math.min(sans.length - 2, LAST_PLY)
      const chosen = new Set(
        Array.from(
          { length: POSITIONS_PER_GAME },
          () => FIRST_PLY + Math.floor(rng() * (last - FIRST_PLY + 1)),
        ),
      )
      const chess = new Chess()
      let lastMove = ''
      try {
        for (let ply = 0; ply <= last; ply += 1) {
          const san = sans[ply] ?? ''
          const fen = chess.fen()
          const inCheck = chess.inCheck()
          const move = chess.move(san)
          if (chosen.has(ply) && !inCheck) {
            const item: Candidate = {
              game: game.headers['Site'] ?? '',
              event: game.headers['Event'] ?? '',
              eco: game.headers['ECO'] ?? '',
              opening: game.headers['Opening'] ?? '',
              result: game.headers['Result'] ?? '',
              ratings: [Number(game.headers['WhiteElo']), Number(game.headers['BlackElo'])],
              ply,
              fen,
              moves: sans.slice(0, ply),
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
          }
          lastMove = move.lan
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
          const moment = await confirm(engine, modules, next)
          if (moment) moments.push(moment)
          done += 1
          if (done % 1000 === 0) console.log(`  ${done} positions searched, ${moments.length} moments`)
        }
      }),
    )

    const byTag: Record<string, number> = {}
    for (const moment of moments) for (const tag of moment.bestTags) byTag[tag] = (byTag[tag] ?? 0) + 1
    const provenance = {
      source: basename(INPUT),
      sha256,
      licence: 'CC0 (database.lichess.org)',
      filter: `rated blitz, rapid and classical, both players ${MIN_RATING}–${MAX_RATING}, plies ${FIRST_PLY}–${LAST_PLY}, ${POSITIONS_PER_GAME} positions per game`,
      engine: `Stockfish 19 lite (stockfish.js), scan depth ${SCAN_DEPTH}, confirmed at depth ${CONFIRM_DEPTH}, MultiPV ${MULTI_PV}`,
      moment: `the move played lost at least ${MIN_LOSS_CP} centipawns against the best, with the best between ${MIN_BEST_CP} and ${MAX_BEST_CP}; good moves are those within ${TOLERANCE_CP}`,
      seed: SEED,
      date: new Date().toISOString().slice(0, 10),
      games,
      atLevel,
      positionsSeen: seen,
      positionsSearched: sample.length,
      moments: moments.length,
      precise: moments.filter((moment) => moment.good <= 2).length,
      byTag,
    }
    await mkdir(resolve('public/data/opening-principles'), { recursive: true })
    await writeFile(PROVENANCE, `${JSON.stringify(provenance, null, 2)}\n`)
    await writeFile(OUTPUT, `${JSON.stringify({ provenance, moments }, null, 2)}\n`)
    console.log(JSON.stringify(provenance, null, 2))
  } finally {
    for (const engine of engines) engine.quit()
    await server.close()
  }
}

await main()
