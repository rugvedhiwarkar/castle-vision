/**
 * Builds the reference answers the tablebase tests check against.
 *
 *   node scripts/build-tablebase-fixtures.ts
 *
 * Places random legal positions of a few small endings (a fixed seed, so reruns ask about the
 * same positions), asks the Lichess tablebase about each, one request at a time, and writes
 * the answers to `src/lib/chess/syzygy/fixtures/lichess.json`. The tests then compare the
 * app's own 3-piece solver and Syzygy reader with Lichess without touching the network.
 */
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Chess } from 'chess.js'

const ENDPOINT = 'https://tablebase.lichess.ovh/standard'
const OUTPUT = resolve('src/lib/chess/syzygy/fixtures/lichess.json')
const PER_MATERIAL = 30
/** White's and black's pieces besides the kings, per ending tested. */
const MATERIALS: readonly [string, string][] = [
  ['Q', ''],
  ['R', ''],
  ['P', ''],
  ['', 'P'],
  ['R', 'P'],
  ['P', 'P'],
  ['R', 'R'],
]

/** Mulberry32: small, seeded and good enough to spread positions over the board. */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

const random = seeded(20261114)
const squareName = (index: number) => `${'abcdefgh'.charAt(index % 8)}${Math.floor(index / 8) + 1}`

function randomFen(white: string, black: string): string {
  for (;;) {
    const pieces = [
      ['K', ...white],
      ['k', ...black.toLowerCase()],
    ].flat()
    const board = new Map<number, string>()
    for (const piece of pieces) {
      let square = Math.floor(random() * 64)
      while (board.has(square)) square = Math.floor(random() * 64)
      board.set(square, piece)
    }
    const pawnOnEdge = [...board].some(
      ([square, piece]) => piece.toLowerCase() === 'p' && (square < 8 || square >= 56),
    )
    if (pawnOnEdge) continue
    const turn = random() < 0.5 ? 'w' : 'b'
    const chess = new Chess()
    chess.clear()
    for (const [square, piece] of board) {
      const color = piece === piece.toUpperCase() ? 'w' : 'b'
      chess.put({ type: piece.toLowerCase() as 'k', color }, squareName(square) as 'a1')
    }
    const fen = `${chess.fen().split(' ')[0]} ${turn} - - 0 1`
    try {
      const position = new Chess(fen)
      // The side not to move may not be in check.
      const flipped = new Chess(fen.replace(` ${turn} `, ` ${turn === 'w' ? 'b' : 'w'} `))
      if (!flipped.inCheck() && !position.isGameOver()) return fen
    } catch {
      // Kings next to each other, and the like: place again.
    }
  }
}

const FIELDS = ['category', 'dtz', 'dtm', 'checkmate', 'stalemate'] as const
const MOVE_FIELDS = [...FIELDS, 'uci', 'san', 'zeroing'] as const

const pick = (data: Record<string, unknown>, fields: readonly string[]) =>
  Object.fromEntries(fields.map((field) => [field, data[field]]))

/** Keeps the fields the tests read, so the fixture stays small. */
function trim(data: unknown): unknown {
  const answer = data as Record<string, unknown> & { moves: Record<string, unknown>[] }
  return { ...pick(answer, FIELDS), moves: answer.moves.map((move) => pick(move, MOVE_FIELDS)) }
}

/** One request at a time, as Lichess asks; after a 429, wait a minute and try again. */
async function ask(fen: string): Promise<unknown> {
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop
    const response = await fetch(`${ENDPOINT}?fen=${encodeURIComponent(fen)}`)
    if (response.status === 429) {
      console.log('  rate-limited; waiting a minute')
      // oxlint-disable-next-line no-await-in-loop
      await new Promise((done) => setTimeout(done, 60_000))
      continue
    }
    if (!response.ok) throw new Error(`${fen}: HTTP ${response.status}`)
    // oxlint-disable-next-line no-await-in-loop
    return trim(await response.json())
  }
}

interface Fixture {
  fen: string
  answer: unknown
}

const fixtures: Fixture[] = []
for (const [white, black] of MATERIALS) {
  console.log(`K${white}vK${black}`)
  for (let i = 0; i < PER_MATERIAL; i++) {
    const fen = randomFen(white, black)
    // oxlint-disable-next-line no-await-in-loop
    fixtures.push({ fen, answer: await ask(fen) })
  }
}
// One position per line: readable diffs, and the folder is left out of Prettier.
await writeFile(OUTPUT, `[\n${fixtures.map((fixture) => JSON.stringify(fixture)).join(',\n')}\n]\n`)
console.log(`Wrote ${fixtures.length} answers to ${OUTPUT}`)
