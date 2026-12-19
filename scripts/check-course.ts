/**
 * Audits an opening course against Lichess.
 *
 *   npm run check:course -- vienna
 *
 * 1. Soundness: every move the player learns is compared with Lichess cloud evaluations
 *    (no login needed), or, where Lichess has none, with the app's own Stockfish run locally
 *    (`npm run data:stockfish` first). Moves outside the engine's top five, or worse than its
 *    best by more than the course rules allow, are reported, unless marked `!?` in the PGN as
 *    a deliberate choice.
 * 2. Coverage (opening repertoires only): wherever the opponent moves inside the course, every
 *    reply the course rules ask for (src/features/openings/tree/rules.ts: in rated Lichess games,
 *    1200–2000, rapid and classical, replies of 3% or more up to move 4 and of 10% or more
 *    after it) must be prepared: the same rules the tree tool builds by. This needs a Lichess token: create one with no permissions at
 *    https://lichess.org/account/oauth/token and put `LICHESS_TOKEN=...` in .env.local
 *    (git-ignored). The token is never printed.
 *
 * Course code is loaded through Vite, so the app's import aliases and `?raw` PGN imports work
 * as they do in the app. Lichess answers are cached and requests spaced out
 * (scripts/lib/lichess.ts). Exits with status 1 when anything is reported.
 */
import { createServer } from 'vite'
import { evaluate, explorer, localSearches, readToken, stopEngine } from './lib/lichess.ts'

/** The parts of the app's modules this script relies on (loaded through Vite). */
interface UciMove {
  from: string
  to: string
  promotion?: string
}
interface LineMove {
  san: string
  uci: UciMove
  fenBefore: string
  nags: readonly number[]
  byPlayer: boolean
}
interface Repertoire {
  course: { title: string; side: 'white' | 'black'; kind: 'repertoire' | 'lessons' }
  chapters: readonly { chapter: { title: string }; lines: readonly { moves: readonly LineMove[] }[] }[]
}
interface CourseRules {
  ratings: readonly number[]
  speeds: readonly string[]
  toleranceCp: number
  minGames: number
}
interface PositionStats {
  games: number
  moves: readonly { uci: string; san: string; share: number }[]
}
interface AppModules {
  findCourse: (id: string) => unknown
  compileCourse: (course: unknown) => Repertoire
  rules: CourseRules
  explorerUrl: (query: {
    database: 'lichess'
    fen: string
    speeds: readonly string[]
    ratings: readonly number[]
  }) => string
  decodeExplorer: (data: unknown) => unknown
  statsFrom: (fen: string, position: unknown, mover: 'white' | 'black') => PositionStats
  coveredReplies: (fen: string, stats: PositionStats, rules: CourseRules) => PositionStats['moves']
}

/** `!?` in the PGN: a move chosen on purpose although the engine prefers another. */
const DELIBERATE_NAG = 5

const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
const toUci = ({ from, to, promotion }: UciMove) => `${from}${to}${promotion ?? ''}`

/** Runs `task` on each item in turn, never two at once, and adds up the issues it reports. */
function sequentially<T>(items: Iterable<T>, task: (item: T) => Promise<number>): Promise<number> {
  return [...items].reduce<Promise<number>>(
    async (total, item) => (await total) + (await task(item)),
    Promise.resolve(0),
  )
}

async function checkSoundness(
  positions: Map<string, { fen: string; move: LineMove }>,
  rules: CourseRules,
): Promise<number> {
  console.log(`\nSoundness: ${positions.size} positions where you move`)
  return sequentially(positions.values(), async ({ fen, move }) => {
    const candidates = (await evaluate(fen))?.candidates ?? []
    const best = candidates[0]
    if (!best) return 0
    const ours = candidates.find((candidate) => candidate.san === move.san)
    const deliberate = move.nags.includes(DELIBERATE_NAG)
    if (deliberate && (!ours || best.cp - ours.cp > rules.toleranceCp)) {
      console.log(
        `  ${fen}\n    ${move.san} is marked !? as a deliberate choice (engine prefers ${best.san})`,
      )
      return 0
    }
    if (!ours) {
      console.log(`  ${fen}\n    ${move.san} is not in the engine's top 5 (best: ${best.san})`)
      return 1
    }
    if (best.cp - ours.cp > rules.toleranceCp) {
      const loss = ((best.cp - ours.cp) / 100).toFixed(2)
      console.log(`  ${fen}\n    ${move.san} is ${loss} worse than ${best.san}`)
      return 1
    }
    return 0
  })
}

async function checkCoverage(
  positions: Map<string, { fen: string; prepared: Set<string> }>,
  token: string,
  app: AppModules,
): Promise<number> {
  const { rules } = app
  console.log(`\nCoverage: ${positions.size} positions where the opponent moves`)
  return sequentially(positions.values(), async ({ fen, prepared }) => {
    const url = app.explorerUrl({ database: 'lichess', fen, speeds: rules.speeds, ratings: rules.ratings })
    const { data } = await explorer(url, token)
    if (data === null) return 0
    const mover = fen.split(' ')[1] === 'w' ? 'white' : 'black'
    const stats = app.statsFrom(fen, app.decodeExplorer(data), mover)
    if (stats.games < rules.minGames) return 0
    const missing = app.coveredReplies(fen, stats, rules).filter((move) => !prepared.has(move.uci))
    if (missing.length === 0) return 0
    const list = missing.map((move) => `${move.san} (${(move.share * 100).toFixed(1)}%)`)
    console.log(`  ${fen}  [${stats.games} games]\n    unprepared: ${list.join(', ')}`)
    return missing.length
  })
}

const courseId = process.argv[2]
if (!courseId) {
  console.error('Usage: npm run check:course -- <course id>')
  process.exit(2)
}

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  logLevel: 'error',
})
let issues = 0
try {
  const load = (path: string) => server.ssrLoadModule(path) as Promise<Record<string, never>>
  const [courses, repertoireModule, rulesModule, explorerModule] = await Promise.all([
    load('/src/features/openings/courses/index.ts'),
    load('/src/features/openings/repertoire.ts'),
    load('/src/features/openings/tree/rules.ts'),
    load('/src/lib/lichess/explorer.ts'),
  ])
  const app: AppModules = {
    findCourse: courses['findCourse'],
    compileCourse: repertoireModule['compileCourse'],
    rules: rulesModule['COURSE_RULES'],
    explorerUrl: explorerModule['explorerUrl'],
    decodeExplorer: explorerModule['decodeExplorer'],
    statsFrom: rulesModule['statsFrom'],
    coveredReplies: rulesModule['coveredReplies'],
  }
  const course = app.findCourse(courseId)
  if (!course) throw new Error(`Unknown course "${courseId}"`)
  const repertoire = app.compileCourse(course)
  console.log(
    `${repertoire.course.title}: ${repertoire.chapters.map(({ chapter }) => chapter.title).join(', ')}`,
  )

  const yours = new Map<string, { fen: string; move: LineMove }>()
  const theirs = new Map<string, { fen: string; prepared: Set<string> }>()
  for (const { lines } of repertoire.chapters) {
    for (const { moves } of lines) {
      for (const move of moves) {
        const key = positionKey(move.fenBefore)
        if (move.byPlayer) {
          yours.set(key, { fen: move.fenBefore, move })
        } else {
          const entry = theirs.get(key) ?? { fen: move.fenBefore, prepared: new Set<string>() }
          entry.prepared.add(toUci(move.uci))
          theirs.set(key, entry)
        }
      }
    }
  }

  issues += await checkSoundness(yours, app.rules)
  if (localSearches() > 0)
    console.log(`  (${localSearches()} positions had no Lichess evaluation: checked locally)`)
  const token = await readToken()
  if (repertoire.course.kind === 'lessons') {
    console.log('\nCoverage: not checked, as this is a lesson course rather than a repertoire.')
  } else if (token) {
    issues += await checkCoverage(theirs, token, app)
  } else {
    console.log(
      '\nCoverage: skipped. Put LICHESS_TOKEN=... in .env.local to check it (see the top of this script).',
    )
  }
} finally {
  stopEngine()
  await server.close()
}

console.log(issues === 0 ? '\nNo issues found.' : `\n${issues} issue(s) found.`)
process.exitCode = issues === 0 ? 0 : 1
