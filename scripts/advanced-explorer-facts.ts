/**
 * The plain-words statistics of the course Opening Principles: Advanced
 * (docs/plans/opening-principles-advanced-course.md, "Inside a chapter"): how often each named
 * position scores for White and Black in Lichess games between 1200–1800 players, rapid and
 * classical, from the Lichess opening explorer (the owner's choice; CC0 data).
 *
 *   npm run data:advanced-facts
 *
 * The positions are listed in scripts/data/opening-principles-advanced/explorer.json. Every answer
 * is cached in .cache/explorer (needs LICHESS_TOKEN in .env.local the first time), and the facts
 * with the date of each answer go to public/data/opening-principles/advanced-explorer.provenance.json,
 * where the lessons' numbers can be checked.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'
import { z } from 'zod'
import { explorer, readToken } from './lib/lichess.ts'

const SPECS = resolve('scripts/data/opening-principles-advanced/explorer.json')
const OUTPUT = resolve('public/data/opening-principles/advanced-explorer.provenance.json')
const SPEEDS = ['rapid', 'classical']
/** The explorer's rating groups covering 1200–1799. */
const RATINGS = [1200, 1400, 1600]

const specSchema = z.array(
  z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    /** Moves from the start, SAN, space-separated. */
    moves: z.string(),
    /** The chapter whose lesson quotes it. */
    chapter: z.string().min(1),
  }),
)

const answerSchema = z.object({
  white: z.number(),
  draws: z.number(),
  black: z.number(),
  moves: z.array(z.object({ san: z.string(), white: z.number(), draws: z.number(), black: z.number() })),
})

const percent = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((1000 * part) / whole) / 10)

async function main(): Promise<void> {
  const token = await readToken()
  if (!token) throw new Error('No LICHESS_TOKEN in .env.local: the explorer needs one.')
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  })
  try {
    const { explorerUrl } = (await server.ssrLoadModule('/src/lib/lichess/explorer.ts')) as {
      explorerUrl(query: { database: string; fen: string; speeds: string[]; ratings: number[] }): string
    }
    const specs = specSchema.parse(JSON.parse(await readFile(SPECS, 'utf8')))
    const facts = []
    for (const spec of specs) {
      const chess = new Chess()
      for (const san of spec.moves.split(' ').filter(Boolean)) chess.move(san)
      const url = explorerUrl({ database: 'lichess', fen: chess.fen(), speeds: SPEEDS, ratings: RATINGS })
      // One request at a time: the explorer asks for that.
      // oxlint-disable-next-line no-await-in-loop
      const { data, fetchedAt } = await explorer(url, token)
      const answer = answerSchema.parse(data)
      const games = answer.white + answer.draws + answer.black
      const replies = answer.moves.slice(0, 6).map((move) => {
        const total = move.white + move.draws + move.black
        return {
          san: move.san,
          share: percent(total, games),
          white: percent(move.white, total),
          draws: percent(move.draws, total),
          black: percent(move.black, total),
          games: total,
        }
      })
      facts.push({
        ...spec,
        fetchedAt: fetchedAt.slice(0, 10),
        games,
        white: percent(answer.white, games),
        draws: percent(answer.draws, games),
        black: percent(answer.black, games),
        replies,
      })
      console.log(
        `${spec.id.padEnd(28)} ${String(games).padStart(9)} games  W ${percent(answer.white, games)}%  D ${percent(answer.draws, games)}%  B ${percent(answer.black, games)}%  ${replies.map((reply) => `${reply.san} ${reply.share}% (W ${reply.white}%)`).join(', ')}`,
      )
    }
    await mkdir(resolve('public/data/opening-principles'), { recursive: true })
    await writeFile(
      OUTPUT,
      `${JSON.stringify(
        {
          source: 'Lichess opening explorer (explorer.lichess.ovh), Lichess database, CC0',
          filter: `speeds ${SPEEDS.join(', ')}; rating groups ${RATINGS.join(', ')} (players about 1200–1800)`,
          facts,
        },
        null,
        2,
      )}\n`,
    )
  } finally {
    await server.close()
  }
}

await main()
