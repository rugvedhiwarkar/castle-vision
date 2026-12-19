import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import fixtures from './fixtures/lichess.json'
import { createSyzygyProber, type PositionAnalysis, type Wdl } from './probe'

interface LichessMove {
  uci: string
  category: string
  dtz: number | null
  zeroing: boolean
  checkmate: boolean
}

interface LichessAnswer {
  category: string
  dtz: number | null
  moves: LichessMove[]
}

const WDL: Record<string, Wdl> = {
  win: 2,
  'syzygy-win': 2,
  'maybe-win': 2,
  'cursed-win': 1,
  draw: 0,
  'blessed-loss': -1,
  'maybe-loss': -2,
  'syzygy-loss': -2,
  loss: -2,
}

const cases = fixtures as { fen: string; answer: LichessAnswer }[]
const pieceCount = (fen: string) => (fen.split(' ')[0] ?? '').replace(/[^a-zA-Z]/g, '').length

const proberFrom = (directory: string) =>
  createSyzygyProber(async (file) => {
    const path = join(directory, file)
    return existsSync(path) ? new Uint8Array(readFileSync(path)) : null
  })

/**
 * DTZ tables store some distances in whole moves, so the exact ply count is open by one: the
 * reader assumes the winner makes the zeroing move, and Lichess sometimes knows better.
 */
const closeEnough = (ours: number | null, theirs: number) => ours !== null && Math.abs(ours - theirs) <= 1

/** Where our analysis differs from Lichess's, as readable lines (empty when they agree). */
function differences(fen: string, ours: PositionAnalysis | null, lichess: LichessAnswer): string[] {
  if (!ours) return [`${fen}: no analysis`]
  const found: string[] = []
  if (ours.wdl !== WDL[lichess.category]) found.push(`${fen}: wdl ${ours.wdl}, Lichess ${lichess.category}`)
  if (lichess.dtz !== null && !closeEnough(ours.dtz, lichess.dtz))
    found.push(`${fen}: dtz ${ours.dtz}, Lichess ${lichess.dtz}`)
  for (const move of lichess.moves) {
    const mine = ours.moves.find(({ uci }) => uci === move.uci)
    if (!mine) {
      found.push(`${fen} ${move.uci}: missing`)
      continue
    }
    const expected = -(WDL[move.category] ?? 0)
    if (mine.wdl !== expected) found.push(`${fen} ${move.uci}: wdl ${mine.wdl}, Lichess ${move.category}`)
    if (move.checkmate || move.zeroing || move.dtz === null || move.dtz === 0) continue
    const fromRoot = -move.dtz - Math.sign(move.dtz)
    if (!closeEnough(mine.dtz, fromRoot))
      found.push(`${fen} ${move.uci}: dtz ${mine.dtz}, Lichess ${fromRoot}`)
  }
  if (ours.moves.length !== lichess.moves.length) found.push(`${fen}: ${ours.moves.length} moves`)
  return found
}

describe('Syzygy probing, against the Lichess tablebase', () => {
  it('agrees on every sampled three-piece position', { timeout: 30_000 }, async () => {
    const prober = proberFrom(join(import.meta.dirname, 'fixtures/tables'))
    const sampled = cases.filter((entry) => pieceCount(entry.fen) === 3)
    const found = await Promise.all(
      sampled.map(async ({ fen, answer }) => differences(fen, await prober.analyse(fen), answer)),
    )
    expect(found.flat()).toEqual([])
  })

  const downloaded = join(import.meta.dirname, '../../../../.cache/syzygy')
  it.skipIf(!existsSync(downloaded))(
    'agrees on every sampled position up to four pieces (needs npm run data:tablebase)',
    async () => {
      const prober = proberFrom(downloaded)
      const found = await Promise.all(
        cases.map(async ({ fen, answer }) => differences(fen, await prober.analyse(fen), answer)),
      )
      expect(found.flat()).toEqual([])
    },
    60_000,
  )

  it('leaves positions it has no tables for to the caller', async () => {
    const prober = proberFrom(join(import.meta.dirname, 'fixtures/tables'))
    // King and pawn each: tables the fixtures leave out.
    expect(await prober.analyse('8/8/8/8/2p5/2k5/2P5/K7 w - - 0 1')).toBeNull()
    expect(await prober.analyse('8/8/8/8/8/2k5/8/KRRRR3 w - - 0 1')).toBeNull()
    // Black in check with White to move: not a position that can arise.
    expect(await prober.analyse('8/8/8/3k4/8/8/8/4K2Q w - - 0 1')).toBeNull()
  })
})
