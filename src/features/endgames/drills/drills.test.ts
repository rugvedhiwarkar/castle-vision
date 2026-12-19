import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createSyzygyProber } from '@/lib/chess/syzygy/probe'
import { TablebaseError } from '@/lib/lichess/tablebase'
import { seededRng } from '@/lib/random'
import { ENDINGS, endingById, type PlayoutGoal } from '../catalogue'
import { drillRemark } from '../playout/words'
import { tablebaseMeasure } from '../tablebase/measure'
import { createTablebase } from '../tablebase/tablebase'
import { afterPractice, dueEndings, reviewCard, reviewGrade } from './cards'
import { hasStalemateMove } from '../positions'
import { drillPosition, isCorrect, judgeDrillMove, perfectLine } from './drills'

const proberFrom = (directory: string) =>
  createSyzygyProber(async (file) => {
    const path = join(directory, file)
    return existsSync(path) ? new Uint8Array(readFileSync(path)) : null
  })
const offline = {
  lookup: async () => {
    throw new TablebaseError('offline')
  },
}
const FIXTURE_TABLES = join(import.meta.dirname, '../../../lib/chess/syzygy/fixtures/tables')
const tablebase = createTablebase({ prober: proberFrom(FIXTURE_TABLES), lichess: offline })
const analyse = (fen: string) => tablebase.analyse(fen)
const measure = tablebaseMeasure(tablebase)

const MATE: PlayoutGoal = { kind: 'mate' }

/** The verdict the drill rules give a move, from its result and mate distance. */
function expectedKind(wdl: number | null, dtm: number | null, fastest: number): string {
  if (wdl !== 2) return 'spoils'
  const over = (dtm ?? 0) - fastest
  return over <= 2 ? 'best' : over <= 8 ? 'slower' : 'too-slow'
}

describe('judging a drill answer', () => {
  // Mate in two: Kb6 boxes the king in; checks drive it round first.
  const fen = '1k6/8/2K5/8/8/8/8/7Q w - - 0 1'

  it('takes the fastest mate, a slightly slower win, and refuses a far slower one', async () => {
    const answer = await analyse(fen)
    const fastest = Math.min(...answer.moves.filter((m) => m.wdl === 2).map((m) => m.dtm ?? Infinity))
    const kinds = answer.moves.map((move) => judgeDrillMove(MATE, answer, move.uci).kind)
    expect(kinds).toEqual(answer.moves.map((move) => expectedKind(move.wdl, move.dtm, fastest)))
    expect(kinds).toContain('slower')
  })

  it('accepts any move that keeps a draw or a promotion win, however long', async () => {
    const answer = await analyse('8/8/8/8/8/k7/3P4/3K4 w - - 0 1')
    const winning = answer.moves.filter((move) => move.wdl === 2)
    for (const move of winning) {
      expect(judgeDrillMove({ kind: 'promote' }, answer, move.uci)).toEqual({ kind: 'best' })
    }
  })

  it('counts right and slower answers as correct', () => {
    expect(isCorrect({ kind: 'best' })).toBe(true)
    expect(isCorrect({ kind: 'slower', plies: 4 })).toBe(true)
    expect(isCorrect({ kind: 'too-slow', plies: 12 })).toBe(false)
    expect(isCorrect({ kind: 'spoils' })).toBe(false)
  })
})

describe('drill positions', () => {
  it('sets random drills nearer the goal than play-outs', async () => {
    const ending = endingById('queen-mate')
    if (!ending || ending.drills.kind !== 'random') throw new Error('queen-mate drills should be random')
    const fen = await drillPosition(ending, seededRng(4), measure, analyse)
    const plies = (await measure(fen))?.plies ?? null
    expect(plies).toBeGreaterThanOrEqual(ending.drills.minPlies ?? 0)
    expect(plies).toBeLessThanOrEqual(ending.drills.maxPlies ?? Infinity)
  })

  // Trap positions are rare among random placements, so the search takes seconds on a busy machine.
  it('sets stalemate-trap drills only where some move stalemates', { timeout: 30_000 }, async () => {
    const ending = endingById('stalemate-traps')
    if (!ending) throw new Error('stalemate-traps should exist')
    const fens = await Promise.all(
      [1, 2, 3].map((seed) => drillPosition(ending, seededRng(seed), measure, analyse)),
    )
    expect(fens.map(hasStalemateMove)).toEqual([true, true, true])
  })

  it('follows a perfect line to the goal', async () => {
    const line = await perfectLine(
      '8/8/8/8/8/k7/3P4/3K4 w - - 0 1',
      { kind: 'promote' },
      analyse,
      seededRng(2),
    )
    expect(line.length).toBeGreaterThan(3)
    for (const { goodShare } of line) expect(goodShare).toBeGreaterThan(0)
  })

  const downloaded = join(import.meta.dirname, '../../../../.cache/syzygy')
  it.skipIf(!existsSync(downloaded))(
    'takes line drills from key moments of their lines (needs npm run data:tablebase)',
    async () => {
      const full = createTablebase({ prober: proberFrom(downloaded), lichess: offline })
      const lineEndings = ENDINGS.filter((ending) => ending.drills.kind === 'line')
      const positions = await Promise.all(
        lineEndings.map(async (ending) => ({
          ending,
          fen: await drillPosition(ending, seededRng(9), measure, (f) => full.analyse(f)),
        })),
      )
      const results = await Promise.all(
        positions.map(async ({ ending, fen }) => ({ id: ending.id, wdl: (await full.analyse(fen)).wdl })),
      )
      expect(results).toEqual(
        positions.map(({ ending }) => ({ id: ending.id, wdl: ending.goal.kind === 'hold' ? 0 : 2 })),
      )
      // A queen keeps the win with nearly any move, so its drills must find the moments where few do.
      const queen = endingById('queen-v-pawn')
      if (!queen) throw new Error('queen-v-pawn should exist')
      const queenFens = await Promise.all(
        [1, 2, 3, 4].map((seed) => drillPosition(queen, seededRng(seed), measure, (f) => full.analyse(f))),
      )
      const shares = await Promise.all(
        queenFens.map(async (fen) => {
          const answer = await full.analyse(fen)
          return answer.moves.filter((move) => move.wdl === answer.wdl).length / answer.moves.length
        }),
      )
      expect(shares.every((share) => share <= 0.5)).toBe(true)
    },
    60_000,
  )
})

describe('concept cards', () => {
  const DAY = 86_400_000
  const T = Date.UTC(2026, 10, 14)

  it('starts a card on a miss and leaves the schedule alone on success', () => {
    const missed = afterPractice({}, 'lucena', true, T)
    expect(missed['lucena']?.dueAt).toBeLessThan(T + DAY)
    expect(afterPractice(missed, 'lucena', false, T + 5)).toBe(missed)
    expect(afterPractice({}, 'lucena', false, T)).toEqual({})
  })

  it('grades reviews by the answer', () => {
    expect(reviewGrade({ kind: 'best' })).toBe('good')
    expect(reviewGrade({ kind: 'slower', plies: 3 })).toBe('hard')
    expect(reviewGrade({ kind: 'too-slow', plies: 9 })).toBe('again')
    expect(reviewGrade({ kind: 'spoils' })).toBe('again')
  })

  it('lists due endings, most overdue first, and pushes a good review out', () => {
    let cards = afterPractice({}, 'rook-mate', true, T)
    cards = afterPractice(cards, 'queen-mate', true, T + 1_000)
    expect(dueEndings(cards, T + DAY)).toEqual(['rook-mate', 'queen-mate'])
    expect(dueEndings(cards, T)).toEqual([])
    const reviewed = reviewCard(
      reviewCard(cards, 'rook-mate', 'good', T + DAY),
      'rook-mate',
      'good',
      T + 2 * DAY,
    )
    expect(dueEndings(reviewed, T + 2 * DAY + 60_000)).toEqual(['queen-mate'])
  })
})

describe('drill words', () => {
  it('praises, nudges and corrects', () => {
    expect(drillRemark({ verdict: { kind: 'best' }, goal: MATE, best: 'Qb7#', mistake: null })).toBe(
      'Right, that is the move.',
    )
    expect(
      drillRemark({ verdict: { kind: 'slower', plies: 4 }, goal: MATE, best: 'Qb7#', mistake: null }),
    ).toBe('That wins too, but queen to b7, checkmate was quicker.')
    expect(
      drillRemark({ verdict: { kind: 'too-slow', plies: 12 }, goal: MATE, best: 'Kb6', mistake: null }),
    ).toBe('That still wins, but far too slowly. King to b6 gets there much faster.')
    expect(
      drillRemark({
        verdict: { kind: 'spoils' },
        goal: MATE,
        best: 'Kb6',
        mistake: { reason: 'stalemate', goal: MATE, reply: null, better: 'Kb6' },
      }),
    ).toBe(
      'Stalemate! My king has no move and is not in check, so it is a draw. Always leave my king a square. Better was king to b6.',
    )
  })
})
