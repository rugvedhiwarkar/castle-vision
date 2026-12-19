import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { endingById } from '@/features/endgames/catalogue'
import { judgeDrillMove } from '@/features/endgames/drills/drills'
import { createTablebase } from '@/features/endgames/tablebase/tablebase'
import { createSyzygyProber, MAX_PIECES } from '@/lib/chess/syzygy/probe'
import { toUci } from '@/lib/chess/uci'
import { TablebaseError } from '@/lib/lichess/tablebase'
import { compileCourse } from '../../repertoire'
import { endgameFundamentals } from '.'

/**
 * Every move of an endgame lesson is checked against the tablebase (docs/plans/endgame-course.md,
 * "Teaching"): the player's moves keep the result at full speed, Viktor's moves keep his result
 * and, where mate distances are known, are the longest defence, and a question that asks for mate
 * has exactly one answer. A demo plays both sides to show an idea, so its moves only keep the result.
 */

const FIXTURES = join(import.meta.dirname, '../../../../lib/chess/syzygy/fixtures/tables')
const DOWNLOADED = join(import.meta.dirname, '../../../../../.cache/syzygy')
const prober = createSyzygyProber(async (file) => {
  for (const directory of [FIXTURES, DOWNLOADED]) {
    const path = join(directory, file)
    if (existsSync(path)) return new Uint8Array(readFileSync(path))
  }
  return null
})
const tablebase = createTablebase({
  prober,
  lichess: {
    lookup: async () => {
      throw new TablebaseError('offline')
    },
  },
})

const { chapters } = compileCourse(endgameFundamentals)
const HOLD = { kind: 'hold', moves: 1 } as const
const pieceCount = (fen: string) => (fen.split(' ')[0] ?? '').replace(/[^a-zA-Z]/g, '').length

for (const { chapter, lines } of chapters) {
  describe(`endgame chapter ${chapter.id}`, () => {
    const ending = chapter.practice ? endingById(chapter.practice) : undefined

    it('names its ending for drills and play-outs, unless it is a demo', () => {
      expect(ending !== undefined || chapter.demo === true).toBe(true)
    })

    it('plays only tablebase-correct moves', { timeout: 60_000 }, async () => {
      const moves = [
        ...new Map(
          lines.flatMap((line) => line.moves).map((move) => [move.fenBefore + move.san, move]),
        ).values(),
      ]
      const problems = await Promise.all(
        moves.map(async (move) => {
          // Positions beyond the tables (a pawn breakthrough, say) were checked with Stockfish or
          // Lichess when written; tables outside the fixtures need the downloaded set.
          if (pieceCount(move.fenBefore) > MAX_PIECES) return null
          const answer = await tablebase.analyse(move.fenBefore).catch((error: unknown) => {
            if (error instanceof TablebaseError && !existsSync(DOWNLOADED)) return null
            throw error
          })
          if (!answer) return null
          const uci = toUci(move.uci)
          const where = `${move.fenBefore} ${move.san}`
          if (move.byPlayer) {
            if (!ending) return `${where}: a player's move in a chapter without an ending`
            // A drawn position (a study like Réti's) is judged by keeping the draw.
            const goal = answer.wdl === 0 ? HOLD : ending.goal
            const verdict = judgeDrillMove(goal, answer, uci)
            if (verdict.kind !== 'best') return `${where}: ${verdict.kind}`
            if (move.question !== null && move.san.endsWith('#')) {
              const mates = answer.moves.filter((candidate) => candidate.checkmate).length
              if (mates !== 1) return `${where}: a question with ${mates} mates`
            }
            return null
          }
          const played = answer.moves.find((candidate) => candidate.uci === uci)
          if (played?.wdl !== answer.wdl) return `${where}: changes the result`
          // Mate distances say how long a defence lasts; where the local tables have none (four
          // pieces or more), the distance to the next pawn move does not, so only the result counts.
          if (chapter.demo || answer.moves.some((candidate) => candidate.dtm === null)) return null
          const longest = Math.max(...answer.moves.map((candidate) => Math.abs(candidate.dtm ?? 0)))
          return Math.abs(played.dtm ?? 0) === longest ? null : `${where}: not the longest defence`
        }),
      )
      expect(problems.filter((problem) => problem !== null)).toEqual([])
    })
  })
}

describe('endgame test chapters', () => {
  it('cover only endings that exist', () => {
    const tests = endgameFundamentals.chapters.flatMap((chapter) => (chapter.test ? [chapter.test] : []))
    expect(tests.length).toBeGreaterThan(0)
    const unknown = tests.flatMap((test) => (test.endings ?? []).filter((id) => !endingById(id)))
    expect(unknown).toEqual([])
  })
})
