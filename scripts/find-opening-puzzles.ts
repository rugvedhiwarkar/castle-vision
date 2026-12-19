/**
 * Picks the Lichess puzzles the course Opening Principles: Foundation may use
 * (docs/plans/opening-principles-course.md, "Positions for exercises and tests").
 *
 *   npm run data:opening-puzzles [-- path/to/lichess_db_puzzle.csv.zst]
 *
 * Reads the puzzle dump (CC0, already in .cache/) and keeps puzzles Lichess tags "opening",
 * rated 400–1200, that pass the research report's tiered quality filter (`goodPuzzle`). In a
 * Lichess puzzle the first move is the opponent's mistake; the opening rules (`moveFacts`) say
 * which rule that mistake broke, so the puzzles can be grouped under the chapters on punishing
 * rule-breakers, loose pieces and traps. Writes the candidates and the counts to
 * .cache/opening-puzzles.json for choosing by hand.
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'
import { goodPuzzle } from './lib/openingExamples.ts'
import { zstdLines } from './lib/zstd.ts'

const INPUT = resolve(process.argv[2] ?? '.cache/lichess_db_puzzle.csv.zst')
const OUTPUT = resolve('.cache/opening-puzzles.json')
const MIN_RATING = 400
const MAX_RATING = 1200
const BAND_WIDTH = 200

interface Rules {
  moveFacts(
    before: string,
    after: string,
    move: { from: string; to: string; promotion?: string },
  ): {
    tags: ReadonlySet<string>
  }
}

interface Kept {
  id: string
  /** The position after the opponent's mistake: the player's turn. */
  fen: string
  /** The opponent's mistake, then the solution (UCI). */
  mistake: string
  solution: string[]
  rating: number
  themes: string[]
  /** What the opponent's mistake was, in the opening rules' terms. */
  mistakeTags: string[]
  opening: string
  game: string
}

const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1)
const sorted = (map: Map<string, number>) => Object.fromEntries([...map].toSorted((a, b) => b[1] - a[1]))

async function main(): Promise<void> {
  if (!existsSync(INPUT)) throw new Error(`No puzzle file at ${INPUT}.`)
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  })
  try {
    const rules = (await server.ssrLoadModule('/src/features/principles/rules.ts')) as Rules
    const input = await readFile(INPUT)
    const sha256 = createHash('sha256').update(input).digest('hex')
    const kept: Kept[] = []
    const byTheme = new Map<string, number>()
    const byBand = new Map<string, number>()
    const byMistake = new Map<string, number>()
    const byOpening = new Map<string, number>()
    let opening = 0
    let inBand = 0
    let header: string[] | null = null

    for (const line of zstdLines(input)) {
      if (!line) continue
      if (!header) {
        header = line.split(',')
        continue
      }
      const [
        id = '',
        fen = '',
        moves = '',
        rating = '',
        deviation = '',
        popularity = '',
        plays = '',
        themes = '',
        game = '',
        tags = '',
      ] = line.split(',')
      const themeList = themes.split(' ').filter(Boolean)
      if (!themeList.includes('opening')) continue
      opening += 1
      const stats = {
        rating: Number(rating),
        deviation: Number(deviation),
        popularity: Number(popularity),
        plays: Number(plays),
      }
      if (stats.rating < MIN_RATING || stats.rating > MAX_RATING) continue
      inBand += 1
      if (!goodPuzzle(stats)) continue

      const [mistake = '', ...solution] = moves.split(' ')
      const chess = new Chess(fen)
      chess.move({
        from: mistake.slice(0, 2),
        to: mistake.slice(2, 4),
        promotion: mistake.slice(4) || undefined,
      })
      const facts = rules.moveFacts(fen, chess.fen(), {
        from: mistake.slice(0, 2),
        to: mistake.slice(2, 4),
        ...(mistake.length > 4 ? { promotion: mistake.slice(4) } : {}),
      })
      const family = tags.split(' ')[0]?.split('_').slice(0, 2).join(' ') ?? ''
      kept.push({
        id,
        fen: chess.fen(),
        mistake,
        solution,
        rating: stats.rating,
        themes: themeList,
        mistakeTags: [...facts.tags],
        opening: tags,
        game,
      })
      for (const theme of themeList) bump(byTheme, theme)
      const band = Math.floor(stats.rating / BAND_WIDTH) * BAND_WIDTH
      bump(byBand, `${band}–${band + BAND_WIDTH - 1}`)
      for (const tag of facts.tags) bump(byMistake, tag)
      if (family) bump(byOpening, family)
    }

    await writeFile(
      OUTPUT,
      `${JSON.stringify(
        {
          provenance: {
            source: basename(INPUT),
            sha256,
            licence: 'CC0 (database.lichess.org)',
            filter: `theme "opening", rated ${MIN_RATING}–${MAX_RATING}, tiered quality filter (goodPuzzle)`,
            date: new Date().toISOString().slice(0, 10),
          },
          opening,
          inBand,
          kept: kept.length,
          byBand: sorted(byBand),
          byTheme: sorted(byTheme),
          byMistake: sorted(byMistake),
          byOpening: sorted(byOpening),
          puzzles: kept,
        },
        null,
        2,
      )}\n`,
    )
    console.log(
      `${opening} opening puzzles, ${inBand} rated ${MIN_RATING}–${MAX_RATING}, ${kept.length} kept`,
    )
    console.log('By rating:', sorted(byBand))
    console.log('By theme:', sorted(byTheme))
    console.log('What the opponent’s mistake was:', sorted(byMistake))
    console.log(`Written to ${OUTPUT}`)
  } finally {
    await server.close()
  }
}

await main()
