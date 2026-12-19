import { describe, expect, it } from 'vitest'
import { applySan, INITIAL_FEN, positionKey } from '@/lib/chess/position'
import { parsePgn } from '@/lib/chess/pgn'
import { draftsFrom } from '../courses/drafts'
import { compileCourse } from '../repertoire'
import { buildTree, TreeError, treeRules, type TreeMove, type TreeSources, type TreeSpec } from './build'
import { DraftError, lineCount, movesAlong, readDraft, whiteEval } from './draftTree'
import { provenanceOf, provenanceSchema } from './provenance'
import {
  chooseOurMove,
  COURSE_RULES,
  coveredReplies,
  isPunishable,
  rareReplies,
  replyLossCp,
  statsFrom,
  type Evaluation,
  type PositionStats,
  type TreeRules,
} from './rules'
import { treePgn } from './treePgn'

const fenAfter = (sans: string): string =>
  sans
    .split(' ')
    .filter(Boolean)
    .reduce((fen, san) => {
      const applied = applySan(fen, san)
      if (!applied) throw new Error(`illegal ${san}`)
      return applied.fen
    }, INITIAL_FEN)

const uciOf = (fen: string, san: string): string => {
  const applied = applySan(fen, san)
  if (!applied) throw new Error(`illegal ${san}`)
  return `${applied.uci.from}${applied.uci.to}${applied.uci.promotion ?? ''}`
}

/** Statistics for the side to move after `path`: [san, games, score] per move. */
function stats(path: string, moves: readonly [string, number, number][]): PositionStats {
  const fen = fenAfter(path)
  const games = moves.reduce((total, [, count]) => total + count, 0)
  return {
    games,
    moves: moves.map(([san, count, score]) => ({
      uci: uciOf(fen, san),
      san,
      games: count,
      share: count / games,
      score,
    })),
  }
}

function evaluation(path: string, moves: readonly [string, number][]): Evaluation {
  const fen = fenAfter(path)
  return {
    source: 'stockfish',
    depth: 18,
    candidates: moves.map(([san, cp]) => ({ uci: uciOf(fen, san), san, cp })),
  }
}

const RULES: TreeRules = { ...COURSE_RULES, minGames: 100, minMoveGames: 30 }

describe('statsFrom', () => {
  it('scores moves for the side to move and reads castling as chess.js does', () => {
    const fen = fenAfter('e4 e5 Nf3 Nc6 Bc4 Bc5')
    const result = statsFrom(
      fen,
      {
        opening: null,
        white: 60,
        draws: 20,
        black: 20,
        total: 100,
        moves: [
          { uci: 'e1h1', san: 'O-O', averageRating: null, white: 30, draws: 10, black: 10, total: 50 },
          { uci: 'c2c3', san: 'c3', averageRating: null, white: 30, draws: 10, black: 10, total: 50 },
        ],
      },
      'black',
    )
    expect(result.games).toBe(100)
    expect(result.moves[0]).toMatchObject({ uci: 'e1g1', san: 'O-O', share: 0.5, score: 0.3 })
  })
})

describe('chooseOurMove', () => {
  const path = 'e4 e5 Nc3 Nf6'

  it('plays the engine move when no alternative scores clearly better', () => {
    const choice = chooseOurMove(
      evaluation(path, [
        ['f4', 20],
        ['Bc4', 10],
      ]),
      stats(path, [
        ['f4', 500, 0.55],
        ['Bc4', 500, 0.56],
      ]),
      RULES,
    )
    expect(choice).toMatchObject({ move: { san: 'f4' }, rule: 'engine' })
  })

  it('takes a practical move within the tolerance that scores clearly better', () => {
    const choice = chooseOurMove(
      evaluation(path, [
        ['f4', 20],
        ['Bc4', -5],
      ]),
      stats(path, [
        ['f4', 500, 0.5],
        ['Bc4', 500, 0.6],
      ]),
      RULES,
    )
    expect(choice).toMatchObject({ move: { san: 'Bc4' }, rule: 'practical', best: { san: 'f4' } })
  })

  it('ignores moves outside the tolerance or with too few games', () => {
    const choice = chooseOurMove(
      evaluation(path, [
        ['f4', 20],
        ['Bc4', -40],
        ['g3', 10],
      ]),
      stats(path, [
        ['f4', 500, 0.5],
        ['Bc4', 500, 0.7],
        ['g3', 10, 0.9],
      ]),
      RULES,
    )
    expect(choice?.rule).toBe('engine')
  })

  it('keeps a decisive advantage the simple way', () => {
    const choice = chooseOurMove(
      evaluation(path, [
        ['f4', 500],
        ['Bc4', 250],
      ]),
      stats(path, [
        ['f4', 100, 0.6],
        ['Bc4', 100, 0.8],
      ]),
      RULES,
    )
    expect(choice).toMatchObject({ move: { san: 'Bc4' }, rule: 'decisive' })
  })

  it('trusts the engine when its move has no games, and returns null with no moves', () => {
    const choice = chooseOurMove(evaluation(path, [['f4', 20]]), null, RULES)
    expect(choice?.rule).toBe('engine')
    expect(chooseOurMove({ source: 'stockfish', depth: 1, candidates: [] }, null, RULES)).toBeNull()
  })
})

describe('replies', () => {
  const position = stats('e4 e5 Nc3', [
    ['Nf6', 600, 0.5],
    ['Nc6', 300, 0.5],
    ['Bc5', 80, 0.5],
    ['d6', 15, 0.5],
    ['Qh4', 5, 0.5],
  ])

  it('covers replies of 3% or more early on and keeps rarer ones for punishing', () => {
    const early = fenAfter('e4 e5 Nc3')
    expect(coveredReplies(early, position, RULES).map((move) => move.san)).toEqual(['Nf6', 'Nc6', 'Bc5'])
    expect(rareReplies(early, position, RULES).map((move) => move.san)).toEqual(['d6', 'Qh4'])
  })

  it('follows only the main replies deeper in a line', () => {
    const deep = fenAfter('e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3')
    expect(coveredReplies(deep, position, RULES).map((move) => move.san)).toEqual(['Nf6', 'Nc6'])
    expect(rareReplies(deep, position, RULES)).toEqual([])
  })

  it('measures how much a reply loses', () => {
    expect(replyLossCp(-20, 180)).toBe(160)
    expect(isPunishable(160, RULES)).toBe(true)
    expect(isPunishable(100, RULES)).toBe(false)
  })
})

const byKey = <T>(table: Record<string, T>) =>
  new Map(Object.entries(table).map(([path, value]) => [positionKey(fenAfter(path)), value]))

/** Sources answering from tables keyed by the SAN path. */
function sources(
  statsByPath: Record<string, PositionStats>,
  evalByPath: Record<string, Evaluation>,
): TreeSources {
  const statsMap = byKey(statsByPath)
  const evalMap = byKey(evalByPath)
  return {
    stats: async (fen) => statsMap.get(positionKey(fen)) ?? null,
    evaluate: async (fen) => evalMap.get(positionKey(fen)) ?? null,
  }
}

const SPEC: TreeSpec = {
  id: 'test',
  title: 'Test',
  side: 'white',
  start: ['e4', 'e5', 'Nc3'],
  fixed: { 'e4 e5 Nc3 Nf6': 'f4' },
}

const paths = (moves: readonly TreeMove[], prefix: readonly string[] = []): string[] =>
  moves.flatMap((move) => {
    const here = [...prefix, move.san]
    return move.children.length === 0
      ? [`${here.join(' ')} [${move.end ?? 'open'}]`]
      : paths(move.children, here)
  })

describe('buildTree', () => {
  const statsTable = {
    'e4 e5 Nc3': stats('e4 e5 Nc3', [
      ['Nf6', 600, 0.5],
      ['Nc6', 380, 0.5],
      ['Qh4', 20, 0.4],
    ]),
    'e4 e5 Nc3 Nf6': stats('e4 e5 Nc3 Nf6', [['f4', 500, 0.55]]),
    'e4 e5 Nc3 Nf6 f4': stats('e4 e5 Nc3 Nf6 f4', [
      ['d5', 400, 0.5],
      ['exf4', 40, 0.5],
    ]),
    'e4 e5 Nc3 Nc6': stats('e4 e5 Nc3 Nc6', [
      ['Bc4', 200, 0.56],
      ['Nf3', 200, 0.55],
    ]),
    'e4 e5 Nc3 Nc6 Bc4': stats('e4 e5 Nc3 Nc6 Bc4', [['Nf6', 50, 0.5]]),
  }
  const evalTable = {
    'e4 e5 Nc3': evaluation('e4 e5 Nc3', [['Nf6', -20]]),
    'e4 e5 Nc3 Nf6': evaluation('e4 e5 Nc3 Nf6', [
      ['Bc4', 20],
      ['f4', 0],
    ]),
    'e4 e5 Nc3 Qh4': evaluation('e4 e5 Nc3 Qh4', [['Nf3', 190]]),
    'e4 e5 Nc3 Qh4 Nf3': evaluation('e4 e5 Nc3 Qh4 Nf3', [['Qd8', -160]]),
    'e4 e5 Nc3 Nc6': evaluation('e4 e5 Nc3 Nc6', [
      ['Bc4', 30],
      ['Nf3', 25],
    ]),
    'e4 e5 Nc3 Nf6 f4 d5': evaluation('e4 e5 Nc3 Nf6 f4 d5', [['fxe5', 10]]),
    'e4 e5 Nc3 Nf6 f4 exf4': evaluation('e4 e5 Nc3 Nf6 f4 exf4', [['e5', 30]]),
  }

  it('follows the rules: fixed moves, covered replies, punished blunders and line ends', async () => {
    const tree = await buildTree(SPEC, sources(statsTable, evalTable), RULES)
    expect(paths(tree)).toEqual([
      'e4 e5 Nc3 Nf6 f4 d5 fxe5 [few-games]',
      'e4 e5 Nc3 Nf6 f4 exf4 e5 [few-games]',
      'e4 e5 Nc3 Nc6 Bc4 [few-games]',
      'e4 e5 Nc3 Qh4 Nf3 [few-games]',
    ])
  })

  it('records why each move is there', async () => {
    const tree = await buildTree(SPEC, sources(statsTable, evalTable), RULES)
    const nc3 = tree[0]?.children[0]?.children[0]
    expect(nc3?.rule).toBe('start')
    const [nf6, nc6, qh4] = nc3?.children ?? []
    expect(nf6).toMatchObject({ rule: 'covered', byPlayer: false, stats: { of: 1000, games: 600 } })
    expect(nf6?.children[0]).toMatchObject({ san: 'f4', rule: 'fixed', eval: { cp: 0, bestSan: 'Bc4' } })
    expect(nc6?.children[0]).toMatchObject({ san: 'Bc4', rule: 'engine' })
    expect(qh4).toMatchObject({ rule: 'punish', lossCp: 170 })
  })

  it('stops at the depth limit', async () => {
    const tree = await buildTree(SPEC, sources(statsTable, evalTable), { ...RULES, maxMoves: 2 })
    expect(paths(tree)).toEqual(['e4 e5 Nc3 Nf6 [depth]', 'e4 e5 Nc3 Nc6 [depth]', 'e4 e5 Nc3 Qh4 [depth]'])
  })

  it("stops at a tree's own, shallower depth limit", async () => {
    const tree = await buildTree({ ...SPEC, maxMoves: 2 }, sources(statsTable, evalTable), RULES)
    expect(paths(tree)).toEqual(['e4 e5 Nc3 Nf6 [depth]', 'e4 e5 Nc3 Nc6 [depth]', 'e4 e5 Nc3 Qh4 [depth]'])
  })

  it('never lets a tree go deeper than the course rules', () => {
    expect(treeRules({ maxMoves: 20 }, RULES).maxMoves).toBe(RULES.maxMoves)
    expect(treeRules({ maxMoves: 3 }, RULES).maxMoves).toBe(3)
    expect(treeRules({}, RULES)).toBe(RULES)
  })

  it('ends a line that transposes into a position already in the tree', async () => {
    const spec: TreeSpec = { id: 't', title: 'T', side: 'white', start: ['e4'] }
    const tree = await buildTree(
      spec,
      sources(
        {
          e4: stats('e4', [
            ['e5', 500, 0.5],
            ['Nc6', 500, 0.5],
          ]),
          'e4 e5': stats('e4 e5', [['Nc3', 300, 0.5]]),
          'e4 Nc6': stats('e4 Nc6', [['Nc3', 300, 0.5]]),
          'e4 e5 Nc3': stats('e4 e5 Nc3', [['Nc6', 300, 0.5]]),
          'e4 Nc6 Nc3': stats('e4 Nc6 Nc3', [['e5', 300, 0.5]]),
        },
        {
          'e4 e5': evaluation('e4 e5', [['Nc3', 20]]),
          'e4 Nc6': evaluation('e4 Nc6', [['Nc3', 20]]),
          'e4 e5 Nc3 Nc6': evaluation('e4 e5 Nc3 Nc6', [['Nf3', 20]]),
        },
      ),
      RULES,
    )
    expect(paths(tree)).toEqual(['e4 e5 Nc3 Nc6 Nf3 [few-games]', 'e4 Nc6 Nc3 e5 [transposition]'])
  })

  it('rejects an illegal fixed move', async () => {
    const spec = { ...SPEC, fixed: { 'e4 e5 Nc3 Nf6': 'Ke3' } }
    await expect(buildTree(spec, sources(statsTable, evalTable), RULES)).rejects.toThrow(TreeError)
  })
})

describe('treePgn and provenance', () => {
  it('writes a PGN the course compiler accepts, with !? on practical choices', async () => {
    const tree = await buildTree(SPEC, sources(smallStats(), smallEvals()), RULES)
    const pgn = treePgn({ Event: 'Test "tree"' }, tree)
    expect(pgn).toContain('[Event "Test \\"tree\\""]')
    expect(pgn).toContain('1. e4 e5 2. Nc3 Nf6 (2... Nc6 3. Bc4 $5 Nf6) 3. f4 d5 (3... exf4 4. e5) 4. fxe5 *')
    const game = parsePgn(pgn)
    expect(game.children[0]?.san).toBe('e4')
    const repertoire = compileCourse({
      id: 'test',
      title: 'Test',
      category: 'openings',
      kind: 'repertoire',
      side: 'white',
      level: { min: 400, max: 3000 },
      tagline: '',
      description: '',
      chapters: [{ id: 'tree', title: 'Tree', summary: '', pgn }],
    })
    expect(repertoire.chapters[0]?.lines).toHaveLength(3)
  })

  it('logs every move in a form that validates', async () => {
    const tree = await buildTree(SPEC, sources(smallStats(), smallEvals()), RULES)
    const log = provenanceOf({ id: 'test', title: 'Test' }, tree, RULES, new Date('2026-11-13T00:00:00Z'))
    expect(provenanceSchema.parse(JSON.parse(JSON.stringify(log)))).toEqual(log)
    expect(log.moves.map((entry) => entry.path)).toContain('e4 e5 Nc3 Nc6 Bc4')
    const bc4 = log.moves.find((entry) => entry.path === 'e4 e5 Nc3 Nc6 Bc4')
    expect(bc4).toMatchObject({ rule: 'practical', byPlayer: true, eval: { bestSan: 'Nf3' } })
  })
})

/** A small tree where 3.Bc4 against 2...Nc6 is a practical choice over the engine's 3.Nf3. */
function smallStats(): Record<string, PositionStats> {
  return {
    'e4 e5 Nc3': stats('e4 e5 Nc3', [
      ['Nf6', 600, 0.5],
      ['Nc6', 400, 0.5],
    ]),
    'e4 e5 Nc3 Nf6 f4': stats('e4 e5 Nc3 Nf6 f4', [
      ['d5', 400, 0.5],
      ['exf4', 100, 0.5],
    ]),
    'e4 e5 Nc3 Nc6': stats('e4 e5 Nc3 Nc6', [
      ['Bc4', 200, 0.6],
      ['Nf3', 200, 0.5],
    ]),
    'e4 e5 Nc3 Nc6 Bc4': stats('e4 e5 Nc3 Nc6 Bc4', [['Nf6', 150, 0.5]]),
  }
}

function smallEvals(): Record<string, Evaluation> {
  return {
    'e4 e5 Nc3 Nf6': evaluation('e4 e5 Nc3 Nf6', [['f4', 0]]),
    'e4 e5 Nc3 Nf6 f4 d5': evaluation('e4 e5 Nc3 Nf6 f4 d5', [['fxe5', 10]]),
    'e4 e5 Nc3 Nf6 f4 exf4': evaluation('e4 e5 Nc3 Nf6 f4 exf4', [['e5', 30]]),
    'e4 e5 Nc3 Nc6': evaluation('e4 e5 Nc3 Nc6', [
      ['Nf3', 30],
      ['Bc4', 20],
    ]),
  }
}

/** The small tree, as the tool would write it. */
const built = async () => {
  const tree = await buildTree(SPEC, sources(smallStats(), smallEvals()), RULES)
  return {
    pgn: treePgn({ Event: 'Test' }, tree),
    provenance: provenanceOf({ id: 'test', title: 'Test' }, tree, RULES, new Date('2026-11-13T00:00:00Z')),
  }
}

describe('readDraft', () => {
  it('joins every move with its provenance entry', async () => {
    const { pgn, provenance } = await built()
    const draft = readDraft(pgn, JSON.parse(JSON.stringify(provenance)), 'white')
    expect(lineCount(draft.moves)).toBe(3)
    const line = movesAlong(draft, [0, 0, 0, 1, 0])
    expect(line.map((move) => move.san)).toEqual(['e4', 'e5', 'Nc3', 'Nc6', 'Bc4'])
    expect(line.at(-1)).toMatchObject({ byPlayer: true, note: { rule: 'practical' } })
    expect(line[3]).toMatchObject({ byPlayer: false, note: { rule: 'covered', stats: { games: 400 } } })
  })

  it('stops a path at an index out of range', async () => {
    const { pgn, provenance } = await built()
    const draft = readDraft(pgn, provenance, 'white')
    expect(movesAlong(draft, [0, 5, 0]).map((move) => move.san)).toEqual(['e4'])
  })

  it('rejects a malformed provenance log', () => {
    expect(() => readDraft('1. e4 *', { version: 99 }, 'white')).toThrow(DraftError)
  })

  it('shows engine scores from White’s side', () => {
    expect(whiteEval(35, 'white')).toBe('+0.35')
    expect(whiteEval(35, 'black')).toBe('−0.35')
    expect(whiteEval(0, 'white')).toBe('0.00')
    expect(whiteEval(9_990, 'black')).toBe('−M')
  })
})

describe('draftsFrom', () => {
  it('offers the specs whose PGN and provenance log both exist', async () => {
    const drafts = draftsFrom(
      [
        { id: 'a', title: 'A' },
        { id: 'b', title: 'B' },
      ],
      { './drafts/a.pgn': async () => '1. e4 *', './drafts/b.pgn': async () => '1. d4 *' },
      { './drafts/a.provenance.json': async () => ({ log: true }) },
    )
    expect(drafts.map((draft) => draft.id)).toEqual(['a'])
    await expect(drafts[0]?.load()).resolves.toEqual({ pgn: '1. e4 *', provenance: { log: true } })
  })
})
