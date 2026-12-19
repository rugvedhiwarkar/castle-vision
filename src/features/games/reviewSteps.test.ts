import { describe, expect, it } from 'vitest'
import type { Score } from '@/features/analysis/engine'
import { INITIAL_FEN } from '@/lib/chess/position'
import { bestFitRating, COARSE_GRID, estimateRatings, fineRatings, spread } from './ratingFit'
import type { GameReview, MoveReview } from './review'
import {
  explainLine,
  markForAccuracy,
  moveComment,
  moveHeadline,
  phaseMarks,
  retryVerdict,
} from './reviewSteps'

const cp = (value: number): Score => ({ kind: 'cp', value })

const move = (overrides: Partial<MoveReview>): MoveReview => ({
  ply: 1,
  color: 'white',
  san: 'e4',
  uci: 'e2e4',
  fenBefore: INITIAL_FEN,
  before: cp(20),
  after: cp(20),
  best: null,
  line: [],
  second: null,
  judgement: null,
  accuracy: 100,
  classification: 'best',
  ...overrides,
})

/** An endgame position: kings, rooks and a few pawns. */
const ENDGAME = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 40'

describe('phaseMarks', () => {
  it('averages each side’s accuracy per phase, leaving out book moves', () => {
    const review = {
      moves: [
        move({ ply: 1, accuracy: 100, classification: 'book' }),
        move({ ply: 3, accuracy: 90 }),
        move({ ply: 5, accuracy: 70 }),
        move({ ply: 79, fenBefore: ENDGAME, accuracy: 40 }),
        move({ ply: 2, color: 'black', accuracy: 10 }),
      ],
    } as unknown as GameReview
    expect(phaseMarks(review, 'white')).toEqual([
      { phase: 'opening', accuracy: 80, mark: 'good' },
      { phase: 'middlegame', accuracy: null, mark: null },
      { phase: 'endgame', accuracy: 40, mark: 'blunder' },
    ])
  })

  it('bands accuracy into marks', () => {
    expect([96, 88, 78, 65, 50, 20].map(markForAccuracy)).toEqual([
      'best',
      'excellent',
      'good',
      'inaccuracy',
      'mistake',
      'blunder',
    ])
  })
})

describe('headline and comment', () => {
  it('names the mark and the better move after a slip', () => {
    const slip = move({ san: 'Nxd4', classification: 'mistake', best: { uci: 'g1f3', san: 'Nf3', pv: [] } })
    expect(moveHeadline(slip)).toBe('Nxd4 is a mistake')
    expect(moveComment(slip)).toContain('Nf3 was best.')
    expect(moveComment(move({ classification: 'best' }))).not.toContain('was best')
  })
})

describe('explainLine', () => {
  /** After 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6: White to move. */
  const RUY = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4'

  it('says what each move takes and what that does, recognises a recapture and ends with the evaluation', () => {
    const steps = explainLine(RUY, ['b5c6', 'd7c6', 'e1g1'], {
      limit: 4,
      score: cp(15),
      previousCapture: null,
    })
    expect(steps.map((step) => step.text)).toEqual([
      'White takes the knight on c6. White is a piece up.',
      'Black takes back on c6. Material is level. That leaves Black with doubled pawns on the c-file.',
      'White castles. Stockfish rates the position +0.15.',
    ])
  })

  it('stops at an illegal move and notes checks', () => {
    const steps = explainLine(INITIAL_FEN, ['e2e4', 'f7f6', 'd1h5', 'e1e5'], {
      limit: 5,
      score: cp(300),
      previousCapture: null,
    })
    expect(steps.map((step) => step.san)).toEqual(['e4', 'f6', 'Qh5+'])
    expect(steps[2]?.text).toContain('with check')
  })
})

describe('retryVerdict', () => {
  const slip = move({
    color: 'white',
    before: cp(50),
    best: { uci: 'g1f3', san: 'Nf3', pv: [] },
    second: { uci: 'b1c3', san: 'Nc3', score: cp(40) },
  })

  it('accepts Stockfish’s move, a close second, and nothing else', () => {
    expect(retryVerdict(slip, 'g1f3')).toBe('best')
    expect(retryVerdict(slip, 'b1c3')).toBe('good')
    expect(retryVerdict(slip, 'h2h4')).toBe('wrong')
    expect(retryVerdict({ ...slip, second: { uci: 'b1c3', san: 'Nc3', score: cp(-400) } }, 'b1c3')).toBe(
      'wrong',
    )
  })
})

const odds = (entries: readonly (readonly [number, number])[]) => new Map(entries)

describe('bestFitRating', () => {
  it('picks the rating that makes the played moves most likely', () => {
    const moves = Array.from({ length: 8 }, () =>
      odds([
        [800, 0.1],
        [1200, 0.4],
        [1600, 0.2],
      ]),
    )
    expect(bestFitRating(moves)).toBe(1200)
  })

  it('needs enough moves, and survives a move one rating never plays', () => {
    expect(bestFitRating([odds([[800, 0.5]])])).toBeNull()
    const moves = [
      ...Array.from({ length: 9 }, () =>
        odds([
          [800, 0.2],
          [1600, 0.6],
        ]),
      ),
      odds([
        [800, 0.3],
        [1600, 0],
      ]),
    ]
    expect(bestFitRating(moves)).toBe(1600)
  })

  it('only compares ratings every move was asked at', () => {
    const moves = Array.from({ length: 6 }, (_, index) =>
      odds(
        index === 0
          ? [[1000, 0.5]]
          : [
              [1000, 0.5],
              [1100, 0.9],
            ],
      ),
    )
    expect(bestFitRating(moves)).toBe(1000)
  })
})

describe('spread and fineRatings', () => {
  it('takes evenly spaced moves when there are too many', () => {
    expect(spread([1, 2, 3, 4, 5, 6], 3)).toEqual([1, 3, 5])
    expect(spread([1, 2], 3)).toEqual([1, 2])
  })

  it('refines around the coarse fit within Maia’s range', () => {
    expect(fineRatings(1400)).toEqual([1200, 1300, 1500, 1600])
    expect(fineRatings(600)).toEqual([700, 800])
  })
})

const side = (color: 'white' | 'black', uci: string) =>
  Array.from({ length: 6 }, () => ({ color, fen: INITIAL_FEN, uci, opponentRating: null }))

describe('estimateRatings', () => {
  it('fits each side coarsely, then finely around its best', async () => {
    const asked: number[][] = []
    // A fake Maia whose favourite move is e2e4 around 1300 and d2d4 around 2000.
    const fake = async (_fen: string, ratings: readonly { self: number; opponent: number }[]) => {
      asked.push(ratings.map((pair) => pair.self))
      return ratings.map(({ self }) => [
        { uci: 'e2e4', probability: 1 / (1 + Math.abs(self - 1300) / 100) },
        { uci: 'd2d4', probability: 1 / (1 + Math.abs(self - 2000) / 100) },
      ])
    }
    const progress: number[] = []
    const result = await estimateRatings([...side('white', 'e2e4'), ...side('black', 'd2d4')], fake, {
      onProgress: (done) => progress.push(done),
    })
    expect(result).toEqual({ white: 1300, black: 2000 })
    expect(asked[0]).toEqual(COARSE_GRID)
    expect(asked[6]).toEqual([1200, 1300, 1500, 1600])
    expect(progress.at(-1)).toBe(24)
  })

  it('leaves a side with too few moves out, and stops when aborted', async () => {
    const few = [{ color: 'white' as const, fen: INITIAL_FEN, uci: 'e2e4', opponentRating: null }]
    expect(await estimateRatings(few, async () => [])).toEqual({ white: null, black: null })
    const controller = new AbortController()
    controller.abort()
    const enough = Array.from({ length: 6 }, () => few[0] as (typeof few)[number])
    await expect(
      estimateRatings(enough, async () => [], { signal: controller.signal }),
    ).rejects.toMatchObject({
      name: 'AbortError',
    })
  })
})
