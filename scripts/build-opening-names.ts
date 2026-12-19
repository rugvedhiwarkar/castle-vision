/**
 * Builds the opening-name lookup from lichess-org/chess-openings (CC0).
 *
 *   node scripts/build-opening-names.ts
 *
 * The source lists every named opening as ECO code, name and the PGN that reaches it.
 * Each PGN is replayed and keyed by the resulting position (the first four FEN fields),
 * so names are found however the position was reached: transpositions included. When two
 * entries reach the same position, the one with the shorter move order wins, matching
 * Lichess's own explorer. Output is served from /data and decoded by
 * src/features/openings/openingNames.ts.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { Chess } from 'chess.js'

const COMMIT = '3ba6b20d31b2e6125cb0e6a2e792f400717d9d39'
const RAW = `https://raw.githubusercontent.com/lichess-org/chess-openings/${COMMIT}`
const FILES = ['a.tsv', 'b.tsv', 'c.tsv', 'd.tsv', 'e.tsv']
const OUTPUT = resolve('public/data/opening-names.v1.json')
const FORMAT_VERSION = 1

interface Entry {
  eco: string
  name: string
  plies: number
}

const positionKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ')

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`GET ${url} failed: HTTP ${response.status}`)
  return response.text()
}

const byKey = new Map<string, Entry>()

const sources = await Promise.all(
  FILES.map(async (file) => ({ file, text: await fetchText(`${RAW}/${file}`) })),
)

for (const { file, text } of sources) {
  const lines = text.trim().split('\n')
  const [header, ...rows] = lines
  if (header?.trim() !== 'eco\tname\tpgn') throw new Error(`${file}: unexpected header "${header}"`)
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t')
    if (!eco || !name || !pgn) throw new Error(`${file}: malformed row "${row}"`)
    const chess = new Chess()
    chess.loadPgn(pgn)
    const key = positionKey(chess.fen())
    const plies = chess.history().length
    const existing = byKey.get(key)
    if (!existing || plies < existing.plies) byKey.set(key, { eco, name, plies })
  }
}

const entries = [...byKey]
  .toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([key, { eco, name }]) => [key, eco, name] as const)

await mkdir(dirname(OUTPUT), { recursive: true })
await writeFile(
  OUTPUT,
  JSON.stringify({
    version: FORMAT_VERSION,
    source: `lichess-org/chess-openings@${COMMIT.slice(0, 12)} (CC0)`,
    entries,
  }),
)
console.log(`Wrote ${entries.length} named positions to ${OUTPUT}`)
