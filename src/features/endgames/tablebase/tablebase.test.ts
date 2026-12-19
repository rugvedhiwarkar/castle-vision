import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import fixtures from '@/lib/chess/syzygy/fixtures/lichess.json'
import { createSyzygyProber } from '@/lib/chess/syzygy/probe'
import { decodeTablebase, TablebaseError, type TablebaseClient } from '@/lib/lichess/tablebase'
import { createTablebase, fromLichess } from './tablebase'

const TABLES = join(import.meta.dirname, '../../../lib/chess/syzygy/fixtures/tables')
const prober = createSyzygyProber(async (file) => {
  try {
    return new Uint8Array(readFileSync(join(TABLES, file)))
  } catch {
    return null
  }
})

const cases = fixtures as { fen: string; answer: unknown }[]
const lichessFor = (fen: string) => decodeTablebase(cases.find((entry) => entry.fen === fen)?.answer)

/** A Lichess client answering from the recorded fixtures, counting its lookups. */
function recordedLichess(): TablebaseClient & { lookups: number } {
  const client = {
    lookups: 0,
    async lookup(fen: string) {
      client.lookups++
      const answer = cases.find((entry) => entry.fen === fen)?.answer
      if (!answer) throw new TablebaseError('unavailable')
      return decodeTablebase(answer)
    },
  }
  return client
}

const threePiece = cases.filter(({ fen }) => (fen.split(' ')[0] ?? '').replace(/[^a-zA-Z]/g, '').length === 3)

describe('the tablebase', () => {
  it('answers three-piece endings from its own tables with the same mate distances as Lichess', async () => {
    const lichess = recordedLichess()
    const tablebase = createTablebase({ prober, lichess })
    const answers = await Promise.all(
      threePiece.slice(0, 30).map(async ({ fen }) => ({ fen, ours: await tablebase.analyse(fen) })),
    )
    for (const { fen, ours } of answers) {
      const theirs = fromLichess(lichessFor(fen))
      expect(ours.source).toBe('tables')
      expect({ fen, wdl: ours.wdl, dtm: ours.dtm }).toEqual({ fen, wdl: theirs.wdl, dtm: theirs.dtm })
      for (const move of ours.moves) {
        const other = theirs.moves.find(({ uci }) => uci === move.uci)
        expect({ fen, uci: move.uci, wdl: move.wdl, dtm: move.dtm }).toEqual({
          fen,
          uci: move.uci,
          wdl: other?.wdl,
          dtm: other?.dtm,
        })
      }
    }
    expect(lichess.lookups).toBe(0)
  })

  it('asks Lichess when its tables cannot answer', async () => {
    const lichess = recordedLichess()
    const tablebase = createTablebase({ prober, lichess })
    // King and pawn against king and pawn: tables the fixtures leave out.
    const pawnEach =
      cases.find(
        ({ fen }) =>
          /^[^ ]*P[^ ]* /.test(fen) &&
          /^[^ ]*p[^ ]* /.test(fen) &&
          !/[qrbnQRBN]/.test(fen.split(' ')[0] ?? ''),
      )?.fen ?? ''
    const answer = await tablebase.analyse(pawnEach)
    expect(answer.source).toBe('lichess')
    expect(lichess.lookups).toBe(1)
  })

  it('turns Lichess distances into ones counted from before each move', () => {
    const answer = fromLichess(
      decodeTablebase({
        checkmate: false,
        stalemate: false,
        dtz: -14,
        dtm: -14,
        category: 'loss',
        moves: [
          {
            uci: 'h1g1',
            san: 'Kg1',
            zeroing: false,
            checkmate: false,
            stalemate: false,
            dtz: 13,
            dtm: 13,
            category: 'win',
          },
        ],
      }),
    )
    expect(answer).toMatchObject({ wdl: -2, dtz: -14, dtm: -14 })
    expect(answer.moves[0]).toMatchObject({ wdl: -2, dtz: -14, dtm: -14 })
  })

  it('refuses positions Lichess cannot judge', () => {
    expect(() =>
      fromLichess(
        decodeTablebase({ checkmate: false, stalemate: false, dtz: null, category: 'unknown', moves: [] }),
      ),
    ).toThrow(TablebaseError)
  })
})
