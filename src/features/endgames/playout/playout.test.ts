import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { threePieceMateDistance } from '@/lib/chess/endgame/threePiece'
import { applyMove } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import { createSyzygyProber } from '@/lib/chess/syzygy/probe'
import { TablebaseError } from '@/lib/lichess/tablebase'
import { seededRng } from '@/lib/random'
import { ENDINGS, endingById, type Ending, type PlayoutGoal } from '../catalogue'
import { recordResult } from '../persistence'
import { accepts, randomPlacement, startingPosition, type Measure } from '../positions'
import { tablebaseMeasure } from '../tablebase/measure'
import { createTablebase, type TablebaseAnswer } from '../tablebase/tablebase'
import { chooseDefence, cleanSlack, goodMoves, grade, judgeMove } from './judge'
import { describeMistake, pieceOn, selfPlayPar } from './playout'
import { finishRemark, mistakeRemark, moveInWords, openingRemark } from './words'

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
/** Positions the local tables answer (up to five pieces); larger ones were checked with Lichess when written. */
const withinTables = (fen: string) => (fen.split(' ')[0] ?? '').replace(/[^a-zA-Z]/g, '').length <= 5
const FIXTURE_TABLES = join(import.meta.dirname, '../../../lib/chess/syzygy/fixtures/tables')
const tablebase = createTablebase({ prober: proberFrom(FIXTURE_TABLES), lichess: offline })
const analyse = (fen: string) => tablebase.analyse(fen)

const MATE: PlayoutGoal = { kind: 'mate' }
const PROMOTE: PlayoutGoal = { kind: 'promote' }
const HOLD: PlayoutGoal = { kind: 'hold', moves: 3 }

/** A bare answer for judging, with only the fields the rules read. */
const answer = (fields: Partial<TablebaseAnswer>): TablebaseAnswer => ({
  source: 'tables',
  wdl: -2,
  dtz: -10,
  dtm: null,
  checkmate: false,
  stalemate: false,
  moves: [],
  ...fields,
})

describe('judging a move', () => {
  const fenAfter = '8/8/8/8/8/2k5/8/K1Q5 b - - 4 3'

  it('keeps a win that is still a win in time', () => {
    expect(judgeMove(MATE, { uci: 'c2c1', fenAfter, after: answer({}), playerMoves: 3 })).toEqual({
      kind: 'keeps',
    })
  })

  it('reaches the goal with mate, or with a promotion that keeps the win', () => {
    expect(
      judgeMove(MATE, { uci: 'c2c1', fenAfter, after: answer({ checkmate: true }), playerMoves: 3 }).kind,
    ).toBe('goal')
    expect(judgeMove(PROMOTE, { uci: 'e7e8q', fenAfter, after: answer({}), playerMoves: 3 }).kind).toBe(
      'goal',
    )
    expect(judgeMove(PROMOTE, { uci: 'e7e8q', fenAfter, after: answer({ wdl: 0 }), playerMoves: 3 })).toEqual(
      {
        kind: 'spoils',
        reason: 'draw',
      },
    )
  })

  const judge = (after: TablebaseAnswer, fen = fenAfter) =>
    judgeMove(MATE, { uci: 'c2c1', fenAfter: fen, after, playerMoves: 3 })

  it('names stalemate, the fifty-move rule and a lost win', () => {
    expect(judge(answer({ wdl: 0, stalemate: true }))).toEqual({ kind: 'spoils', reason: 'stalemate' })
    expect(judge(answer({ wdl: -1 }))).toEqual({ kind: 'spoils', reason: 'fifty-moves' })
    expect(judge(answer({ dtz: -10 }), '8/8/8/8/8/2k5/8/K1Q5 b - - 95 60')).toEqual({
      kind: 'spoils',
      reason: 'fifty-moves',
    })
    expect(judge(answer({ wdl: 0, dtz: 0 }))).toEqual({ kind: 'spoils', reason: 'draw' })
  })

  it('holds a draw until the moves are up, the pawn is gone or the opponent can win', () => {
    const attacker = '4k3/R7/1r6/4K3/4P3/8/8/8 w - - 1 2'
    const hold = (after: TablebaseAnswer, playerMoves: number, fen = attacker) =>
      judgeMove(HOLD, { uci: 'b6c6', fenAfter: fen, after, playerMoves })
    expect(hold(answer({ wdl: 0, dtz: 0 }), 1)).toEqual({ kind: 'keeps' })
    expect(hold(answer({ wdl: 0, dtz: 0 }), 3)).toEqual({ kind: 'goal' })
    expect(hold(answer({ wdl: 0, dtz: 0 }), 1, '4k3/R7/1r6/4K3/8/8/8/8 w - - 0 2')).toEqual({ kind: 'goal' })
    expect(hold(answer({ wdl: 2, dtz: 15 }), 1)).toEqual({ kind: 'spoils', reason: 'loss' })
  })
})

describe('the computer’s defence', () => {
  it('holds out longest when lost, against the real tables', async () => {
    const position = await analyse('8/8/8/4k3/8/8/1Q6/K7 b - - 0 1')
    const move = chooseDefence(position, seededRng(3))
    const longest = Math.max(...position.moves.map((m) => Math.abs(m.dtm ?? 0)))
    expect(Math.abs(move.dtm ?? 0)).toBe(longest)
  })

  it('takes a draw when there is one', async () => {
    // The black king can take the undefended queen.
    const position = await analyse('8/8/8/8/8/8/1kQ5/7K b - - 0 1')
    expect(chooseDefence(position, seededRng(1)).san).toBe('Kxc2')
  })
})

describe('par and grades', () => {
  it('plays a queen mate out in exactly the moves the mate distance says', async () => {
    const fen = '8/8/8/4k3/8/8/2Q5/K7 w - - 0 1'
    const distance = threePieceMateDistance(fen)
    expect(distance?.result).toBe('win')
    const par = await selfPlayPar(fen, MATE, analyse)
    expect(par).toBe(Math.ceil((distance?.result === 'win' ? distance.plies : 0) / 2))
  })

  it('has no par for winning a pawn, which the tables cannot time', async () => {
    expect(await selfPlayPar('8/8/8/8/8/Q7/2p5/1k2K3 w - - 0 1', { kind: 'capture' }, analyse)).toBeNull()
  })

  it('promotes a pawn with the win kept', async () => {
    expect(await selfPlayPar('8/8/8/8/8/3k4/3P4/3K4 w - - 0 1', PROMOTE, analyse)).toBeNull()
    expect(await selfPlayPar('8/8/8/8/8/k7/3P4/3K4 w - - 0 1', PROMOTE, analyse)).toBeGreaterThan(0)
  })

  it('grades by mistakes and moves over par', () => {
    expect(cleanSlack(4)).toBe(5)
    expect(cleanSlack(20)).toBe(10)
    expect(grade(MATE, 1, 5, 5)).toBe('missed')
    expect(grade(MATE, 0, 10, 5)).toBe('clean')
    expect(grade(MATE, 0, 11, 5)).toBe('solved')
    expect(grade(MATE, 0, 30, null)).toBe('solved')
    expect(grade(HOLD, 0, 3, null)).toBe('solved')
  })

  it('counts results per ending', () => {
    const once = recordResult({}, 'queen-mate', 'clean', 10)
    expect(recordResult(once, 'queen-mate', 'missed', 20)).toEqual({
      'queen-mate': { played: 2, solved: 1, clean: 1, lastPlayed: 20 },
    })
  })
})

describe('mistakes in words', () => {
  it('reads moves aloud', () => {
    expect(moveInWords('Rd4')).toBe('rook to d4')
    expect(moveInWords('Kxe5+')).toBe('king takes e5, check')
    expect(moveInWords('e8=Q#')).toBe('pawn to e8, making a queen, checkmate')
    expect(moveInWords('dxe5')).toBe('pawn takes e5')
  })

  it('finds the piece on a square', () => {
    expect(pieceOn('8/8/8/8/8/8/1kQ5/7K b - - 0 1', 'c2')).toBe('Q')
    expect(pieceOn('8/8/8/8/8/8/1kQ5/7K b - - 0 1', 'd2')).toBeNull()
  })

  it('explains a hanging queen and points to the better move', async () => {
    const before = await analyse('8/8/8/8/8/1k6/8/K1Q5 w - - 0 1')
    const fenAfter = '8/8/8/8/8/1k6/2Q5/K7 b - - 1 1'
    const after = await analyse(fenAfter)
    const verdict = judgeMove(MATE, { uci: 'c1c2', fenAfter, after, playerMoves: 1 })
    expect(verdict).toEqual({ kind: 'spoils', reason: 'draw' })
    if (verdict.kind !== 'spoils') return
    const mistake = describeMistake(MATE, verdict.reason, before, fenAfter, after)
    expect(mistake.facts.reply).toEqual({ san: 'Kxc2', captures: 'Q' })
    expect(mistake.better?.san).toBe(goodMoves(MATE, before)[0]?.san)
    expect(mistakeRemark(mistake.facts)).toMatch(
      /^That leaves your queen where I can take it\. After king takes c2/,
    )
  })

  it('says stalemate plainly', () => {
    expect(mistakeRemark({ reason: 'stalemate', goal: MATE, reply: null, better: 'Qb6' })).toBe(
      'Stalemate! My king has no move and is not in check, so it is a draw. Always leave my king a square. Better was queen to b6. Have another go.',
    )
  })

  it('opens with the method and, for mates, the distance', () => {
    expect(openingRemark('Box me in.', MATE, 17)).toBe('Box me in. With best play, this is mate in 9.')
    expect(openingRemark('Hold on.', HOLD, null)).toBe('Hold on.')
  })

  it('closes with the grade', () => {
    expect(finishRemark(MATE, 'clean', 9, 9)).toBe('Mate in 9 moves: as fast as it gets. Clean!')
    expect(finishRemark(PROMOTE, 'solved', 30, 12)).toMatch(/12 moves would do/)
  })
})

const measure = tablebaseMeasure(tablebase)

/** For each ending, whether the position it sets up is one its source accepts. */
async function setUp(endings: readonly Ending[], measureWith: Measure) {
  return Promise.all(
    endings.map(async (ending) => {
      const fen = await startingPosition(ending, seededRng(3), measureWith)
      const assessment = await measureWith(fen)
      const accepted =
        assessment !== null && ending.source.kind === 'random' && accepts(ending.source, fen, assessment)
      return { id: ending.id, accepted }
    }),
  )
}

const allAccepted = (endings: readonly Ending[]) =>
  endings.map((ending) => ({ id: ending.id, accepted: true }))

describe('starting positions', () => {
  it('places pieces legally, with White to move', () => {
    const rng = seededRng(7)
    for (let i = 0; i < 50; i++) expect(randomPlacement('P', rng)).toMatch(/ w - - 0 1$/)
  })

  it('keeps random positions within the ending’s band', async () => {
    const ending = endingById('queen-mate')
    if (!ending || ending.source.kind !== 'random') throw new Error('queen-mate should be random')
    const { minPlies, maxPlies } = ending.source
    const fen = await startingPosition(ending, seededRng(11), measure)
    const plies = (await measure(fen))?.plies ?? null
    expect(plies).toBeGreaterThanOrEqual(minPlies ?? 0)
    expect(plies).toBeLessThanOrEqual(maxPlies ?? Infinity)
  })

  /** Every random ending with its piece count, kings included. */
  const random = ENDINGS.flatMap((ending) =>
    ending.source.kind === 'random'
      ? [{ ending, pieces: 2 + ending.source.pieces.length + (ending.source.blackPieces?.length ?? 0) }]
      : [],
  )

  it('sets up a position for every random ending up to four pieces', { timeout: 60_000 }, async () => {
    const small = random.filter(({ pieces }) => pieces <= 4).map(({ ending }) => ending)
    expect(await setUp(small, measure)).toEqual(allAccepted(small))
  })

  it.skipIf(!existsSync(join(import.meta.dirname, '../../../../.cache/syzygy')))(
    'sets up a position for every five-piece random ending (needs npm run data:tablebase)',
    { timeout: 120_000 },
    async () => {
      const full = createTablebase({
        prober: proberFrom(join(import.meta.dirname, '../../../../.cache/syzygy')),
        lichess: offline,
      })
      const large = random.filter(({ pieces }) => pieces === 5).map(({ ending }) => ending)
      expect(await setUp(large, tablebaseMeasure(full))).toEqual(allAccepted(large))
    },
  )

  it('puts Black to move, keeps pawns on their files and ranks', () => {
    const rng = seededRng(5)
    for (let i = 0; i < 40; i++) {
      const fen = randomPlacement('Q', rng, {
        blackPieces: 'P',
        toMove: 'black',
        pawnFiles: 'rook',
        pawnRanks: [3, 5],
      })
      const [placement = '', toMove] = fen.split(' ')
      const rows = placement.split('/')
      const pawnRow = rows.findIndex((row) => row.includes('p'))
      expect(toMove).toBe('b')
      expect(8 - pawnRow).toBeGreaterThanOrEqual(3)
      expect(8 - pawnRow).toBeLessThanOrEqual(5)
      expect(/^p|p$/.test(rows[pawnRow] ?? '')).toBe(true)
    }
  })

  it('picks another fixed position when asked for a new one', async () => {
    const ending = endingById('lucena')
    if (!ending || ending.source.kind !== 'fixed') throw new Error('lucena should be fixed')
    const first = ending.source.fens[0]
    const picks = await Promise.all(
      Array.from({ length: 10 }, (_, seed) =>
        startingPosition(ending, seededRng(seed), async () => null, first),
      ),
    )
    expect(picks).not.toContain(first)
  })

  const downloaded = join(import.meta.dirname, '../../../../.cache/syzygy')
  it.skipIf(!existsSync(downloaded))(
    'has fixed positions with the result the goal needs (needs npm run data:tablebase)',
    async () => {
      const full = createTablebase({ prober: proberFrom(downloaded), lichess: offline })
      const fixed = ENDINGS.flatMap((ending) =>
        ending.source.kind === 'fixed'
          ? ending.source.fens.filter(withinTables).map((fen) => ({ ending, fen }))
          : [],
      )
      const results = await Promise.all(
        fixed.map(async ({ ending, fen }) => ({
          fen,
          wdl: (await full.analyse(fen)).wdl,
          expected: ending.goal.kind === 'hold' ? 0 : 2,
        })),
      )
      for (const { fen, wdl, expected } of results) expect({ fen, wdl }).toEqual({ fen, wdl: expected })
    },
  )
})

/**
 * Plays a position out as the page does, the player always choosing the first good move:
 * every move must be judged as keeping the result, and the line must reach the goal.
 */
async function playOut(fen: string, goal: PlayoutGoal, analyseWith: typeof analyse) {
  const rng = seededRng(5)
  let position = fen
  for (let playerMoves = 1; playerMoves <= 80; playerMoves++) {
    // oxlint-disable-next-line no-await-in-loop
    const before = await analyseWith(position)
    const move = goodMoves(goal, before)[0]
    if (!move) return { verdict: 'no good move', playerMoves }
    const fenAfter = applyMove(position, parseUci(move.uci))?.fen ?? ''
    // oxlint-disable-next-line no-await-in-loop
    const after = await analyseWith(fenAfter)
    const verdict = judgeMove(goal, { uci: move.uci, fenAfter, after, playerMoves })
    if (verdict.kind !== 'keeps') return { verdict: verdict.kind, playerMoves }
    const reply = chooseDefence(after, rng)
    position = applyMove(fenAfter, parseUci(reply.uci))?.fen ?? ''
  }
  return { verdict: 'too long', playerMoves: 80 }
}

describe('whole play-outs with best play', () => {
  it('mates with the queen and promotes the pawn', async () => {
    expect((await playOut('8/8/8/4k3/8/8/2Q5/K7 w - - 0 1', MATE, analyse)).verdict).toBe('goal')
    expect((await playOut('8/8/8/8/8/k7/3P4/3K4 w - - 0 1', PROMOTE, analyse)).verdict).toBe('goal')
  })

  const downloaded = join(import.meta.dirname, '../../../../.cache/syzygy')
  it.skipIf(!existsSync(downloaded))(
    'wins every Lucena and holds every Philidor (needs npm run data:tablebase)',
    async () => {
      const full = createTablebase({ prober: proberFrom(downloaded), lichess: offline })
      const fixed = ENDINGS.flatMap((ending) =>
        ending.source.kind === 'fixed'
          ? ending.source.fens.filter(withinTables).map((fen) => ({ goal: ending.goal, fen }))
          : [],
      )
      const results = await Promise.all(
        fixed.map(async ({ goal, fen }) => ({
          fen,
          verdict: (await playOut(fen, goal, (f) => full.analyse(f))).verdict,
        })),
      )
      for (const { fen, verdict } of results) expect({ fen, verdict }).toEqual({ fen, verdict: 'goal' })
    },
    60_000,
  )
})
