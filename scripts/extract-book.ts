/**
 * Reads a chess book from Project Gutenberg into material for writing a course:
 *
 *   npm run data:book -- .cache/books/lasker-chess-strategy.txt
 *
 * Writes, next to the book (in .cache, git-ignored, never shipped):
 * - `<name>.diagrams.json`: every text diagram, its number, line and piece placement;
 * - `<name>.games.json`: every numbered game, replayed from descriptive notation into
 *   standard moves, with the first move that could not be read, if any;
 * - `<name>.games.pgn`: the games that replayed in full.
 *
 * Each diagram printed inside a game is matched against the replayed game: a match confirms
 * the replay and gives the diagram its side to move. Only positions and moves are extracted;
 * the book's text stays in the book.
 *
 * Misprints the replay cannot get past are fixed in `scripts/books/<book>.corrections.json`,
 * by game and ply, each with the reason.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'

interface Settled {
  ply: number
  text: string
  san: string
  candidates: readonly string[]
}
interface DescriptiveModule {
  replayDescriptive: (
    startFen: string,
    moves: readonly string[],
  ) => {
    sans: string[]
    fen: string
    error: { ply: number; text: string; result: unknown } | null
    settled: Settled[]
  }
}
interface Corrections {
  games: Record<string, Record<string, { move: string; why: string }>>
}
interface DiagramModule {
  diagramPlacement: (lines: readonly string[]) => string | null
  placementOf: (fen: string) => string
}

interface Diagram {
  number: number | null
  line: number
  placement: string | null
  /** Full FEN when the diagram was found in a replayed game. */
  fen: string | null
  game: number | null
  /** Ply of the game after which the diagram stands. */
  ply: number | null
}

interface BookGame {
  number: string
  line: number
  white: string
  black: string
  opening: string
  /** The moves as printed. */
  moves: string[]
  sans: string[]
  error: { ply: number; text: string } | null
  /** Ambiguous moves settled by the rest of the game, to check by hand. */
  settled: Settled[]
}

/** Lines that close a game rather than move in it. */
const isMove = (entry: string) => !/^(resigns?|mate|draw|drawn|1-0|0-1|½-½)\.?$/i.test(entry.trim())

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

const path = process.argv[2]
if (!path) {
  console.error('Usage: npm run data:book -- <book.txt>')
  process.exit(1)
}

const lines = (await readFile(path, 'utf8')).split(/\r?\n/)
const correctionsPath = join('scripts', 'books', `${basename(path, '.txt')}.corrections.json`)
const corrections: Corrections = await readFile(correctionsPath, 'utf8').then(
  (text) => JSON.parse(text) as Corrections,
  () => ({ games: {} }),
)
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
})

try {
  const { replayDescriptive } = (await server.ssrLoadModule(
    '/src/lib/chess/descriptive.ts',
  )) as DescriptiveModule
  const { diagramPlacement, placementOf } = (await server.ssrLoadModule(
    '/src/lib/chess/textDiagram.ts',
  )) as DiagramModule

  // Diagrams: from the rank-8 row to the "Diag. N" label below the board.
  const diagrams: Diagram[] = []
  for (const [index, text] of lines.entries()) {
    if (!/^\s*8\s*\|/.test(text)) continue
    const block = lines.slice(index, index + 16)
    const label = lines
      .slice(index + 16, index + 22)
      .map((entry) => /Diag(?:ram)?\.?\s*(\d+)/i.exec(entry)?.[1])
      .find(Boolean)
    diagrams.push({
      number: label ? Number(label) : null,
      line: index + 1,
      placement: diagramPlacement(block),
      fen: null,
      game: null,
      ply: null,
    })
  }

  // Games: "GAME No. 12" up to the next game; move rows are indented, in two columns.
  const starts = lines.flatMap((text, index) => {
    // A heading stands alone on its line; "Game No. 19)" in the prose is a reference.
    const match = /^\s*GAME\s+No\.?\s*(\d+[a-z]?)\.?\s*$/i.exec(text)
    return match?.[1] ? [{ number: match[1], index }] : []
  })
  const games: BookGame[] = []
  for (const [position, { number, index }] of starts.entries()) {
    const end = starts[position + 1]?.index ?? lines.length
    const section = lines.slice(index, end)
    const players = section
      .map((text) => /White:\s*(.+?)\.?\s+Black:\s*(.+?)\.?\s*$/.exec(text))
      .find(Boolean)
    const opening = section
      .slice(1, 6)
      .find((text) => /\(compare|Opening|Gambit|Defence|Game/i.test(text) && !/White:/.test(text))
    const moves: string[] = []
    for (const text of section) {
      const row = /^\s{4,}(\d+)\.\s*(.*)$/.exec(text)
      const lone = /^\s{12,}(\S[^ ]*(?: (?:QR|KR|mate|ch))?)\s*$/.exec(text)
      if (row) {
        const ply = (Number(row[1]) - 1) * 2
        const [first, second] = (row[2] ?? '').trim().split(/\s{2,}/)
        if (!first || ply < moves.length - 1 || ply > moves.length) continue
        if (/^\.{2,}$/.test(first)) {
          if (second && isMove(second) && moves.length === ply + 1) moves.push(second.trim())
        } else if (moves.length === ply && isMove(first)) {
          moves.push(first.trim())
          if (second && isMove(second)) moves.push(second.trim())
        }
      } else if (
        lone?.[1] &&
        moves.length % 2 === 1 &&
        /[-x]|Castles|O-O/.test(lone[1]) &&
        !/Resign/i.test(lone[1])
      ) {
        // Black's reply printed alone, after notes on White's move.
        moves.push(lone[1])
      }
    }
    for (const [ply, { move }] of Object.entries(corrections.games[number] ?? {}))
      moves[Number(ply) - 1] = move
    const replay = replayDescriptive(START, moves)
    games.push({
      number,
      line: index + 1,
      white: players?.[1]?.trim() ?? '?',
      black: players?.[2]?.trim() ?? '?',
      opening: opening?.trim() ?? '',
      moves,
      sans: replay.sans,
      error: replay.error ? { ply: replay.error.ply, text: replay.error.text } : null,
      settled: replay.settled,
    })

    // Diagrams inside this game's section: find the ply they show.
    const fens = [START]
    const chess = new Chess(START)
    for (const san of replay.sans) {
      chess.move(san)
      fens.push(chess.fen())
    }
    for (const diagram of diagrams) {
      if (diagram.line <= index || diagram.line > end || !diagram.placement) continue
      const ply = fens.findIndex((fen) => placementOf(fen) === diagram.placement)
      if (ply < 0) continue
      Object.assign(diagram, { fen: fens[ply], game: Number.parseInt(number, 10), ply })
    }
  }

  const stem = join(dirname(path), basename(path, '.txt'))
  await writeFile(`${stem}.diagrams.json`, JSON.stringify(diagrams, null, 1))
  await writeFile(`${stem}.games.json`, JSON.stringify(games, null, 1))
  const pgn = games
    .filter((game) => game.error === null && game.sans.length > 0)
    .map((game) => {
      const chess = new Chess()
      chess.setHeader('Event', `Book game ${game.number}`)
      chess.setHeader('White', game.white)
      chess.setHeader('Black', game.black)
      for (const san of game.sans) chess.move(san)
      return chess.pgn()
    })
    .join('\n\n')
  await writeFile(`${stem}.games.pgn`, `${pgn}\n`)

  const read = diagrams.filter((diagram) => diagram.placement).length
  const placed = diagrams.filter((diagram) => diagram.fen).length
  const complete = games.filter((game) => game.error === null).length
  console.log(`Diagrams: ${diagrams.length} found, ${read} read, ${placed} matched to a game position.`)
  console.log(`Games: ${games.length} found, ${complete} replayed in full.`)
  for (const game of games) {
    for (const entry of game.settled) {
      console.log(
        `  Game ${game.number}, ply ${entry.ply}: "${entry.text}" read as ${entry.san} (${entry.candidates.join(' or ')})`,
      )
    }
  }
  for (const game of games.filter((entry) => entry.error)) {
    console.log(
      `  Game ${game.number} (line ${game.line}): stopped at ply ${game.error?.ply}, "${game.error?.text}"`,
    )
  }
  for (const diagram of diagrams.filter((entry) => !entry.placement)) {
    console.log(`  Diagram ${diagram.number ?? '?'} (line ${diagram.line}) could not be read.`)
  }
} finally {
  await server.close()
}
