/**
 * Builds a course's move tree from Lichess statistics and the engine.
 *
 *   npm run build:tree -- vienna-gambit
 *
 * Applies the course rules (src/features/openings/tree/rules.ts) from the tree's start
 * moves and writes, into src/features/openings/courses/<course>/drafts/:
 *   <tree>.pgn              the bare tree (moves and !? marks, no commentary)
 *   <tree>.provenance.json  why every move is there: rule, statistics, evaluation
 *
 * Needs LICHESS_TOKEN in .env.local (a token with no permissions, from
 * https://lichess.org/account/oauth/token); the token is never printed. Positions with no
 * Lichess cloud evaluation are searched with the app's Stockfish (`npm run data:stockfish`).
 * Answers are cached in .cache/, so a rebuild only asks for what is new.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createServer } from 'vite'
import { evaluate, explorer, localSearches, readToken, stopEngine } from './lib/lichess.ts'

/** The parts of the app's modules this script relies on (loaded through Vite). */
type Color = 'white' | 'black'
interface TreeSpec {
  id: string
  title: string
  side: Color
}
interface TreeMove {
  children: TreeMove[]
  end: string | null
}
interface TreeRules {
  ratings: readonly number[]
  speeds: readonly string[]
}
interface AppModules {
  trees: readonly { courseId: string; spec: TreeSpec }[]
  rules: TreeRules
  buildTree: (
    spec: TreeSpec,
    sources: { stats(fen: string): Promise<unknown>; evaluate(fen: string): Promise<unknown> },
    rules: TreeRules,
    onVisit: (path: readonly string[]) => void,
  ) => Promise<TreeMove[]>
  treeRules: (spec: TreeSpec, rules: TreeRules) => TreeRules
  statsFrom: (fen: string, position: unknown, mover: Color) => { games: number }
  explorerUrl: (query: {
    database: 'lichess'
    fen: string
    speeds: readonly string[]
    ratings: readonly number[]
  }) => string
  decodeExplorer: (data: unknown) => unknown
  treePgn: (headers: Record<string, string>, moves: readonly TreeMove[]) => string
  provenanceOf: (
    tree: TreeSpec,
    moves: readonly TreeMove[],
    rules: TreeRules,
    builtAt: Date,
    statsFetched: { from: string; to: string } | null,
  ) => unknown
}

async function loadApp(): Promise<AppModules> {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  })
  try {
    const load = (path: string) => server.ssrLoadModule(path) as Promise<Record<string, never>>
    const [trees, rules, build, explorerModule, pgn, provenance] = await Promise.all([
      load('/src/features/openings/courses/trees.ts'),
      load('/src/features/openings/tree/rules.ts'),
      load('/src/features/openings/tree/build.ts'),
      load('/src/lib/lichess/explorer.ts'),
      load('/src/features/openings/tree/treePgn.ts'),
      load('/src/features/openings/tree/provenance.ts'),
    ])
    return {
      trees: trees['TREES'],
      rules: rules['COURSE_RULES'],
      buildTree: build['buildTree'],
      treeRules: build['treeRules'],
      statsFrom: rules['statsFrom'],
      explorerUrl: explorerModule['explorerUrl'],
      decodeExplorer: explorerModule['decodeExplorer'],
      treePgn: pgn['treePgn'],
      provenanceOf: provenance['provenanceOf'],
    }
  } finally {
    await server.close()
  }
}

const treeId = process.argv[2]
const app = await loadApp()
const entry = app.trees.find(({ spec }) => spec.id === treeId)
if (!entry) {
  console.error(
    `Usage: npm run build:tree -- <tree id>\nTrees: ${app.trees.map(({ spec }) => spec.id).join(', ')}`,
  )
  process.exit(2)
}
const token = await readToken()
if (!token) {
  console.error('Put LICHESS_TOKEN=... in .env.local first (see the top of this script).')
  process.exit(2)
}

const { spec, courseId } = entry
const fetchDates: string[] = []
const sources = {
  async stats(fen: string) {
    const url = app.explorerUrl({
      database: 'lichess',
      fen,
      speeds: app.rules.speeds,
      ratings: app.rules.ratings,
    })
    const { data, fetchedAt } = await explorer(url, token)
    if (data === null) return null
    fetchDates.push(fetchedAt)
    const mover: Color = fen.split(' ')[1] === 'w' ? 'white' : 'black'
    const stats = app.statsFrom(fen, app.decodeExplorer(data), mover)
    return stats.games === 0 ? null : stats
  },
  evaluate,
}

console.log(`Building "${spec.title}"`)
let visited = 0
let moves: TreeMove[]
try {
  moves = await app.buildTree(spec, sources, app.rules, (path) => {
    visited += 1
    if (visited % 10 === 0) console.log(`  ${visited} positions · ${path.join(' ')}`)
  })
} finally {
  stopEngine()
}

const ends = new Map<string, number>()
let lines = 0
const tally = (nodes: readonly TreeMove[]) => {
  for (const node of nodes) {
    if (node.children.length === 0) {
      lines += 1
      ends.set(node.end ?? 'open', (ends.get(node.end ?? 'open') ?? 0) + 1)
    }
    tally(node.children)
  }
}
tally(moves)

const builtAt = new Date()
const sortedDates = fetchDates.toSorted()
const statsFetched =
  sortedDates.length > 0 ? { from: sortedDates[0] ?? '', to: sortedDates.at(-1) ?? '' } : null
const dir = join('src/features/openings/courses', courseId, 'drafts')
await mkdir(dir, { recursive: true })
const pgn = app.treePgn(
  {
    Event: spec.title,
    Annotator: 'Castle Vision tree tool',
    Date: builtAt.toISOString().slice(0, 10).replaceAll('-', '.'),
  },
  moves,
)
await writeFile(join(dir, `${spec.id}.pgn`), pgn)
await writeFile(
  join(dir, `${spec.id}.provenance.json`),
  `${JSON.stringify(app.provenanceOf(spec, moves, app.treeRules(spec, app.rules), builtAt, statsFetched), null, 2)}\n`,
)

console.log(`\n${lines} lines, ${visited} positions visited`)
for (const [end, count] of [...ends].toSorted(([, a], [, b]) => b - a)) console.log(`  ${count} end: ${end}`)
if (localSearches() > 0)
  console.log(`  (${localSearches()} positions had no Lichess evaluation: searched locally)`)
console.log(`Written to ${dir}/${spec.id}.pgn and .provenance.json`)
