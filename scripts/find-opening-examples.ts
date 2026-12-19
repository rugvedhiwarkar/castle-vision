/**
 * Finds real games for the course Opening Principles: Foundation
 * (docs/plans/opening-principles-course.md, "Positions for exercises and tests").
 *
 *   npm run data:opening-examples [-- path/to/lichess_db_standard_rated_YYYY-MM.pgn.zst]
 *
 * Streams a Lichess monthly database (CC0; by default January 2015 in .cache/), keeps rated
 * blitz, rapid and classical games between two 800–1300 players, and
 *
 * - counts how often they fell into the known traps (`TRAPS`), which chooses chapter 10's traps;
 * - finds moves in the first 12 that break an opening rule (`moveFacts`) and were punished in
 *   the game within a few moves, then has Stockfish check a sample of each rule: the move lost a
 *   pawn or more, and a principled move was within half a pawn of the best;
 * - finds "nothing" moves (no development, centre pawn, castling or capture) where a move of the
 *   positive rules was as good as the best, for the "find the principled move" exercises.
 *
 * Writes everything to .cache/opening-examples.json for choosing exercises by hand, with the
 * input's checksum and the engine settings. Player names are never written: a chosen game is
 * cited by its Lichess link only.
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'
import { playedAtLevel, readPgnGames, sanMoves } from './lib/endgameExamples.ts'
import { punished, PUNISH_PLIES, TRAPS, trapsIn, type Side } from './lib/openingExamples.ts'
import { startStockfish, type EngineLine, type LocalEngine } from './lib/stockfish.ts'
import { zstdLines } from './lib/zstd.ts'

const INPUT = resolve(process.argv[2] ?? '.cache/lichess_db_standard_rated_2015-01.pgn.zst')
const OUTPUT = resolve('.cache/opening-examples.json')
const MIN_RATING = 800
const MAX_RATING = 1300
/** The opening: the first 12 moves of each side. */
const OPENING_PLIES = 24
/** "Nothing" moves are looked for in the first 8 moves, where the positive rules matter most. */
const MISSED_PLIES = 16
/** Positions per rule checked by Stockfish, drawn at random (seeded) from all candidates. */
const SAMPLE_PER_RULE = 300
const DEPTH = 12
const MULTI_PV = 5
const ENGINES = 4
/** A rule-breaking move counts when it lost at least this much and a principled move kept within the tolerance. */
const LOSS_CP = 100
const TOLERANCE_CP = 50
/** A missed principled move counts when it was this close to the best and the played move lost this much. */
const NEAR_BEST_CP = 20
const MISSED_LOSS_CP = 50
const TRAP_EXAMPLES = 5
/** Trap moments kept per trap, for the chapter on traps (both sides of each). */
const TRAP_MOMENTS = 40
/** Positions kept where connecting the rooks was the job left. */
const ROOK_SAMPLE = 400
const TRAPS_OUTPUT = resolve('.cache/opening-traps.json')
/** Only the scan: trap moments and rook positions, no Stockfish checks (`TRAPS_ONLY=1`). */
const TRAPS_ONLY = process.env['TRAPS_ONLY'] === '1'
const SEED = 0x6f70656e // "open"
/** For a quick trial run: stop after this many games (`MAX_GAMES=20000 npm run …`). */
const MAX_GAMES = Number(process.env['MAX_GAMES'] ?? Infinity)

type MoveTag =
  | 'develops'
  | 'towards-centre'
  | 'castles'
  | 'centre-pawn'
  | 'same-piece-twice'
  | 'early-queen'
  | 'edge-pawn'
  | 'f-pawn'
  | 'king-walk'
  | 'leaves-loose'
  | 'captures'
  | 'attacks-queen'

/** The parts of the app's opening rules this script uses (loaded through Vite). */
interface Rules {
  moveFacts(
    before: string,
    after: string,
    move: { from: string; to: string; promotion?: string },
  ): {
    tags: ReadonlySet<MoveTag>
  }
  development(fen: string, color: Side): { minorsOut: number; castled: boolean; rooksConnected: boolean }
  classifyMove(
    fen: string,
    move: { from: string; to: string; promotion?: string },
  ): { tags: ReadonlySet<MoveTag> } | null
}

const BREAKS = [
  'early-queen',
  'same-piece-twice',
  'edge-pawn',
  'f-pawn',
  'king-walk',
  'leaves-loose',
] as const
const MISSED = ['missed-centre', 'missed-development', 'missed-castling'] as const
type Rule = (typeof BREAKS)[number] | (typeof MISSED)[number]
const CONSTRUCTIVE: readonly MoveTag[] = ['develops', 'castles', 'centre-pawn', 'captures']

interface Candidate {
  rule: Rule
  game: string
  event: string
  ratings: [white: number, black: number]
  ply: number
  moveNumber: number
  side: Side
  fen: string
  played: string
  uci: string
  tags: MoveTag[]
  /** The game's moves before and after, for context. */
  before: string[]
  after: string[]
  check?: Check
}

interface Check {
  verified: boolean
  best: { san: string; score: number }
  playedScore: number
  loss: number
  /** The engine's top moves that follow the rules, with their scores. */
  principled: { san: string; score: number }[]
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

/** A seeded uniform sample of a stream (Algorithm R), with the stream's length. */
class Reservoir<T> {
  readonly items: T[] = []
  seen = 0
  readonly #capacity: number
  readonly #rng: () => number
  constructor(capacity: number, rng: () => number) {
    this.#capacity = capacity
    this.#rng = rng
  }
  offer(item: T) {
    this.seen += 1
    if (this.items.length < this.#capacity) this.items.push(item)
    else {
      const slot = Math.floor(this.#rng() * this.seen)
      if (slot < this.#capacity) this.items[slot] = item
    }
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

function sanOf(fen: string, uci: string): string {
  try {
    return new Chess(fen).move(uciMove(uci)).san
  } catch {
    return uci
  }
}

const hasAny = (tags: ReadonlySet<MoveTag>, wanted: readonly MoveTag[]) => wanted.some((tag) => tags.has(tag))

/** Whether a move (by its tags) is what `rule`'s exercises would ask for. */
function wantedFor(rule: Rule, tags: ReadonlySet<MoveTag>): boolean {
  switch (rule) {
    case 'missed-centre':
      return tags.has('centre-pawn') && !tags.has('leaves-loose')
    case 'missed-development':
      return tags.has('develops') && tags.has('towards-centre') && !tags.has('leaves-loose')
    case 'missed-castling':
      return tags.has('castles')
    default:
      return hasAny(tags, CONSTRUCTIVE) && !hasAny(tags, BREAKS)
  }
}

async function check(engine: LocalEngine, rules: Rules, candidate: Candidate): Promise<Check> {
  const lines = await engine.analyse(candidate.fen, { depth: DEPTH, multiPv: MULTI_PV })
  const bestLine = lines[0]
  const best = scoreOf(bestLine)
  const after = new Chess(candidate.fen)
  after.move(uciMove(candidate.uci))
  const reply = await engine.analyse(after.fen(), { depth: DEPTH, multiPv: 1 })
  const playedScore = after.isCheckmate() ? -10_000 : after.isDraw() ? 0 : -scoreOf(reply[0])
  const loss = best - playedScore
  const principled = lines.flatMap((line) => {
    const facts = rules.classifyMove(candidate.fen, uciMove(line.move))
    return facts && wantedFor(candidate.rule, facts.tags)
      ? [{ san: sanOf(candidate.fen, line.move), score: scoreOf(line) }]
      : []
  })
  const missed = (MISSED as readonly string[]).includes(candidate.rule)
  const verified = missed
    ? loss >= MISSED_LOSS_CP && principled.some(({ score }) => best - score <= NEAR_BEST_CP)
    : loss >= LOSS_CP && principled.some(({ score }) => best - score <= TOLERANCE_CP)
  return {
    verified,
    best: { san: bestLine ? sanOf(candidate.fen, bestLine.move) : '', score: best },
    playedScore,
    loss,
    principled,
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
    const rules = (await server.ssrLoadModule('/src/features/principles/rules.ts')) as Rules
    const input = await readFile(INPUT)
    const sha256 = createHash('sha256').update(input).digest('hex')
    const rng = mulberry32(SEED)
    const samples = new Map<Rule, Reservoir<Candidate>>(
      [...BREAKS, ...MISSED].map((rule) => [rule, new Reservoir<Candidate>(SAMPLE_PER_RULE, rng)]),
    )
    /** Rule-breaking moves seen in the first 12 moves, punished or not. */
    const breaksSeen = new Map<Rule, number>()
    const trapHits = new Map<string, { games: number; white: number; black: number; examples: string[] }>()
    const trapMoments = new Map<string, unknown[]>()
    const rookSample = new Reservoir<unknown>(ROOK_SAMPLE, rng)
    let games = 0
    let atLevel = 0
    let openingMoves = 0

    for await (const game of readPgnGames(zstdLines(input))) {
      games += 1
      if (games > MAX_GAMES) break
      if (games % 100_000 === 0) console.log(`  ${games} games read, ${atLevel} at level`)
      if (!playedAtLevel(game.headers, MIN_RATING, MAX_RATING)) continue
      atLevel += 1
      const sans = sanMoves(game.movetext)
      const site = game.headers['Site'] ?? ''

      const hits = trapsIn(sans)
      for (const hit of hits) {
        const tally = trapHits.get(hit.trap) ?? { games: 0, white: 0, black: 0, examples: [] }
        tally.games += 1
        tally[hit.victim] += 1
        if (tally.examples.length < TRAP_EXAMPLES) tally.examples.push(site)
        trapHits.set(hit.trap, tally)
      }

      const window = Math.min(
        sans.length,
        Math.max(OPENING_PLIES + PUNISH_PLIES, ...hits.map((hit) => hit.mistakePly + 2)),
      )
      const chess = new Chess()
      const fens = [chess.fen()]
      const ucis: string[] = []
      const inCheck: boolean[] = []
      let legal = true
      for (const san of sans.slice(0, window)) {
        inCheck.push(chess.inCheck())
        try {
          ucis.push(chess.move(san).lan)
        } catch {
          legal = false
          break
        }
        fens.push(chess.fen())
      }
      if (!legal) continue
      const mated = sans.length <= window && (sans.at(-1) ?? '').endsWith('#')

      for (const hit of hits) {
        const moments = trapMoments.get(hit.trap) ?? []
        const at = (ply: number) => ({ fen: fens[ply] ?? '', played: sans[ply] ?? '', uci: ucis[ply] ?? '' })
        if (moments.length < TRAP_MOMENTS && hit.mistakePly >= 0 && fens[hit.mistakePly + 1])
          moments.push({
            game: site,
            victim: hit.victim,
            moves: sans.slice(0, hit.mistakePly),
            mistake: at(hit.mistakePly),
            punishment: at(hit.mistakePly + 1),
            after: sans.slice(hit.mistakePly + 2, hit.mistakePly + 8),
          })
        trapMoments.set(hit.trap, moments)
      }

      for (let ply = 12; ply < ucis.length - 1; ply += 1) {
        const side: Side = ply % 2 === 0 ? 'white' : 'black'
        const fen = fens[ply] ?? ''
        const now = rules.development(fen, side)
        if (now.minorsOut < 4 || !now.castled || now.rooksConnected || inCheck[ply]) continue
        rookSample.offer({
          game: site,
          side,
          ply,
          fen,
          moves: sans.slice(0, ply),
          played: sans[ply] ?? '',
          connected: rules.development(fens[ply + 1] ?? '', side).rooksConnected,
        })
        break
      }

      for (let ply = 0; ply < Math.min(OPENING_PLIES, ucis.length); ply += 1) {
        const fen = fens[ply] ?? ''
        const uci = ucis[ply] ?? ''
        const { tags } = rules.moveFacts(fen, fens[ply + 1] ?? '', uciMove(uci))
        openingMoves += 1
        const candidate = (rule: Rule): Candidate => ({
          rule,
          game: site,
          event: game.headers['Event'] ?? '',
          ratings: [Number(game.headers['WhiteElo']), Number(game.headers['BlackElo'])],
          ply,
          moveNumber: Math.floor(ply / 2) + 1,
          side: ply % 2 === 0 ? 'white' : 'black',
          fen,
          played: sans[ply] ?? '',
          uci,
          tags: [...tags],
          before: sans.slice(Math.max(0, ply - 6), ply),
          after: sans.slice(ply + 1, ply + 1 + PUNISH_PLIES),
        })

        for (const rule of BREAKS) {
          if (!tags.has(rule)) continue
          breaksSeen.set(rule, (breaksSeen.get(rule) ?? 0) + 1)
          if (punished(fens, ply, mated)) samples.get(rule)?.offer(candidate(rule))
        }

        if (ply >= MISSED_PLIES || inCheck[ply] || hasAny(tags, CONSTRUCTIVE)) continue
        const options = new Chess(fen).moves({ verbose: true })
        const missed: Rule[] = []
        if (options.some((move) => move.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(move.to)))
          missed.push('missed-centre')
        if (options.some((move) => (move.piece === 'n' || move.piece === 'b') && /[18]$/.test(move.from)))
          missed.push('missed-development')
        if (options.some((move) => move.isKingsideCastle() || move.isQueensideCastle()))
          missed.push('missed-castling')
        for (const rule of missed) samples.get(rule)?.offer(candidate(rule))
      }
    }
    console.log(`${games} games, ${atLevel} between two ${MIN_RATING}–${MAX_RATING} players`)
    await writeFile(
      TRAPS_OUTPUT,
      `${JSON.stringify(
        {
          source: basename(INPUT),
          sha256,
          traps: Object.fromEntries(trapMoments),
          rooks: rookSample.items,
        },
        null,
        2,
      )}\n`,
    )
    console.log(`Trap moments and rook positions written to ${TRAPS_OUTPUT}`)
    if (TRAPS_ONLY) return

    engines.push(...(await Promise.all(Array.from({ length: ENGINES }, startStockfish))))
    const queue = [...samples.values()].flatMap((sample) => sample.items)
    let done = 0
    await Promise.all(
      engines.map(async (engine) => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          // Each engine works through the shared queue one position at a time.
          // oxlint-disable-next-line no-await-in-loop
          next.check = await check(engine, rules, next)
          done += 1
          if (done % 200 === 0) console.log(`  ${done} positions checked by Stockfish`)
        }
      }),
    )

    const summary = [...samples].map(([rule, sample]) => {
      const verified = sample.items.filter((item) => item.check?.verified).length
      const found = sample.seen
      return {
        rule,
        seen: breaksSeen.get(rule) ?? null,
        candidates: found,
        checked: sample.items.length,
        verified,
        estimatedVerified: sample.items.length ? Math.round((found * verified) / sample.items.length) : 0,
      }
    })
    // oxlint-disable-next-line oxc/no-map-spread -- a new record per item, built once
    const traps = TRAPS.map((trap) => {
      const tally = trapHits.get(trap.id) ?? { games: 0, white: 0, black: 0, examples: [] }
      return {
        id: trap.id,
        name: trap.name,
        ...tally,
        per10k: Math.round((tally.games / atLevel) * 100_000) / 10,
      }
    }).toSorted((a, b) => b.games - a.games)

    await writeFile(
      OUTPUT,
      `${JSON.stringify(
        {
          provenance: {
            source: basename(INPUT),
            sha256,
            licence: 'CC0 (database.lichess.org)',
            filter: `rated blitz, rapid and classical, both players ${MIN_RATING}–${MAX_RATING}`,
            engine: `Stockfish 19 lite (stockfish.js), depth ${DEPTH}, MultiPV ${MULTI_PV}`,
            seed: SEED,
            date: new Date().toISOString().slice(0, 10),
          },
          games,
          atLevel,
          openingMoves,
          traps,
          summary,
          candidates: Object.fromEntries([...samples].map(([rule, sample]) => [rule, sample.items])),
        },
        null,
        2,
      )}\n`,
    )

    console.log('\nTraps fallen into (games, per 10,000 games at this level):')
    for (const trap of traps) console.log(`  ${trap.games}\t${trap.per10k}\t${trap.name}`)
    console.log(
      '\nCandidates per rule (seen in the first 12 moves / punished or missed / checked / verified / estimated):',
    )
    for (const row of summary)
      console.log(
        `  ${row.rule}: ${row.seen ?? '–'} / ${row.candidates} / ${row.checked} / ${row.verified} / ~${row.estimatedVerified}`,
      )
    console.log(`Written to ${OUTPUT}`)
  } finally {
    for (const engine of engines) engine.quit()
    await server.close()
  }
}

await main()
