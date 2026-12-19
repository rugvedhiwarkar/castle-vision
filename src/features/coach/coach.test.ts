import { describe, expect, it } from 'vitest'
import type { Score } from '@/features/analysis/engine'
import type { Game, PositionEval } from '@/features/games/model'
import { reviewGame } from '@/features/games/review'
import type { Insights } from '@/features/plan/insights'
import { INITIAL_FEN } from '@/lib/chess/position'
import { gameFacts, sanLine, scoreFor, weekFacts, type MomentFact } from './facts'
import { allowedMoves, inventedMoves, movesIn } from './moveCheck'
import { gameWalkthrough, weekTemplate } from './templates'
import { walkthroughText } from './walkthrough'

const cp = (value: number): Score => ({ kind: 'cp', value })
const at = (score: Score, pv: string[]): PositionEval => ({ score, pv, depth: 16 })

/** 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6?? 4. Qxf7#, played by the owner as Black. */
const SCHOLAR: Game = {
  id: 'g',
  source: 'chesscom',
  url: null,
  white: { name: 'Rival', rating: 1180 },
  black: { name: 'Me', rating: 1120 },
  playerColor: 'black',
  result: '1-0',
  termination: null,
  timeClass: 'blitz',
  timeControl: '180',
  playedAt: 0,
  importedAt: 0,
  startFen: INITIAL_FEN,
  moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'],
  sans: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'],
  clocks: [178_000, 179_000, 170_000, 172_000, 160_000, 45_000, 150_000],
  analysis: {
    build: 'lite',
    movetimeMs: 1000,
    completedAt: 1,
    positions: [
      at(cp(30), ['e2e4']),
      at(cp(35), ['e7e5']),
      at(cp(30), ['g1f3']),
      at(cp(0), ['b8c6']),
      at(cp(10), ['f1c4']),
      at(cp(30), ['g7g6', 'h5f3', 'g8f6', 'g1e2']),
      at({ kind: 'mate', moves: 1, winner: 'white' }, ['h5f7']),
      at({ kind: 'mate', moves: 0, winner: 'white' }, []),
    ],
  },
  puzzlesFoundAt: 1,
  analysisWanted: true,
}

const facts = () => {
  const review = reviewGame(SCHOLAR)
  if (!review) throw new Error('The test game should be analysed')
  const result = gameFacts(SCHOLAR, review, "King's Pawn Game: Wayward Queen Attack", 'Blitz')
  if (!result) throw new Error('The owner’s side is known')
  return result
}

describe('scoreFor', () => {
  it('writes scores from the given side', () => {
    expect(scoreFor(cp(120), 'white')).toBe('+1.20')
    expect(scoreFor(cp(120), 'black')).toBe('−1.20')
    expect(scoreFor({ kind: 'mate', moves: 1, winner: 'white' }, 'black')).toBe('mated in 1')
    expect(scoreFor({ kind: 'mate', moves: 3, winner: 'black' }, 'black')).toBe('mate in 3')
  })
})

describe('sanLine', () => {
  it('turns an engine line into SAN and stops at an illegal move', () => {
    expect(sanLine(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3'], 2)).toEqual(['e4', 'e5'])
    expect(sanLine(INITIAL_FEN, ['e2e4', 'e2e4'], 5)).toEqual(['e4'])
  })
})

describe('gameFacts', () => {
  it('describes the game from the owner’s side, with marks and key moments', () => {
    expect(facts()).toEqual({
      kind: 'game',
      you: { name: 'Me', color: 'black', rating: 1120, accuracy: expect.any(Number) },
      opponent: { name: 'Rival', rating: 1180, accuracy: expect.any(Number) },
      result: 'loss',
      speed: 'Blitz',
      opening: "King's Pawn Game: Wayward Queen Attack",
      moves: 4,
      marks: { you: { best: 2, blunder: 1 }, opponent: { best: 3, good: 1 } },
      moments: [
        {
          ply: 6,
          moveNumber: '3...',
          side: 'you',
          played: 'Nf6',
          mark: 'blunder',
          swing: '−0.30 → mated in 1',
          engineLine: ['g6', 'Qf3', 'Nf6', 'Ne2'],
          better: 'g6',
          nextBest: null,
          punish: null,
          phase: 'opening',
          clockSeconds: 45,
        },
      ],
      allMoves: SCHOLAR.sans,
    })
  })

  it('needs to know which side was the owner’s', () => {
    const review = reviewGame(SCHOLAR)
    expect(review && gameFacts({ ...SCHOLAR, playerColor: null }, review, null, 'Blitz')).toBeNull()
  })
})

const moment = (overrides: Partial<MomentFact>): MomentFact => ({
  ply: 21,
  moveNumber: '11.',
  side: 'you',
  played: 'Bxh7+',
  mark: 'brilliant',
  swing: '+1.20 → +1.30',
  engineLine: ['Bxh7+', 'Kxh7', 'Ng5+'],
  better: null,
  nextBest: null,
  punish: null,
  phase: 'middlegame',
  clockSeconds: null,
  ...overrides,
})

describe('templates', () => {
  it('walks through a game’s key moments from the facts alone', () => {
    const walkthrough = gameWalkthrough(facts())
    expect(walkthrough.intro).toContain(
      "You lost this blitz game against Rival from the King's Pawn Game: Wayward Queen Attack.",
    )
    expect(walkthrough.intro).toContain('Stockfish counts 1 blunder of yours.')
    expect(walkthrough.moments).toEqual([
      {
        ply: 6,
        text: '3... Nf6 was a blunder with 45 seconds left: the evaluation went from −0.30 → mated in 1. g6 was better (g6 Qf3 Nf6 Ne2).',
      },
    ])
    expect(walkthrough.closing).toContain('Your costly moment came in the opening.')
    expect(inventedMoves(walkthroughText(walkthrough), facts())).toEqual([])
  })

  it('praises a clean game', () => {
    const clean = gameWalkthrough({
      ...facts(),
      moments: [],
      marks: { you: {}, opponent: {} },
      result: 'win',
    })
    expect(clean.intro).toContain('Stockfish found no mistakes or blunders of yours.')
    expect(clean.closing).toBe('A clean game from you. Keep playing like that.')
  })

  it('names good moves, misses and the opponent’s errors', () => {
    const base = facts()
    const text = (fact: MomentFact) => gameWalkthrough({ ...base, moments: [fact] }).moments[0]?.text ?? ''
    expect(text(moment({}))).toBe(
      '11. Bxh7+!! Brilliant: you gave up material, and Stockfish rates it the best move. The idea runs Bxh7+ Kxh7 Ng5+.',
    )
    expect(text(moment({ mark: 'great', played: 'Qd2', nextBest: { move: 'Qe2', score: '−1.50' } }))).toBe(
      '11. Qd2! A great move: the only good one in the position. The next best, Qe2, would have left you at −1.50.',
    )
    expect(text(moment({ mark: 'miss', played: 'Qd2', better: 'Bxh7+', swing: '+3.00 → +0.40' }))).toBe(
      '11. Qd2 missed your chance. Your opponent had just gone wrong, and Bxh7+ would have made them pay (Bxh7+ Kxh7 Ng5+). Instead the evaluation went from +3.00 → +0.40.',
    )
    const punish = { move: 'Bxh7+', line: ['Bxh7+', 'Kxh7'], found: true }
    expect(
      text(moment({ side: 'opponent', mark: 'blunder', moveNumber: '10...', played: 'Nf6', punish })),
    ).toBe(
      '10... Nf6 was a blunder by your opponent (+1.20 → +1.30 for you). You punished it with Bxh7+ (Bxh7+ Kxh7).',
    )
    expect(
      text(moment({ side: 'opponent', mark: 'mistake', played: 'Nf6', punish: { ...punish, found: false } })),
    ).toContain('Bxh7+ would have punished it (Bxh7+ Kxh7).')
    const praised = gameWalkthrough({
      ...base,
      marks: { you: { brilliant: 1, great: 2, mistake: 1 }, opponent: {} },
    })
    expect(praised.intro).toContain('You played 1 brilliant move and 2 great moves, and made 1 mistake.')
  })

  it('sums up the week from the insights', () => {
    const insights: Insights = {
      gamesAnalysed: 12,
      phases: [],
      weakestPhase: 'middlegame',
      missedThemes: [{ theme: 'fork', count: 5 }],
      timeTrouble: { errors: 8, inTimeTrouble: 3 },
      conversion: { winningGames: 4, won: 2 },
    }
    const week = weekFacts({ name: 'Asha', ratingGoal: 1500, insights, puzzleRating: 1234.4, plan: [] })
    expect(week.puzzleRating).toBe(1234)
    expect(week.missedTactics).toEqual([{ tactic: 'Fork', count: 5 }])
    const text = weekTemplate(week)
    expect(text).toContain('Asha, I have looked at 12 games of yours.')
    expect(text).toContain('You give away the most in the middlegame.')
    expect(text).toContain('The tactic you miss most is the fork (5 times).')
    expect(text).toContain('3 of your 8 mistakes came with little time on the clock.')
    expect(text).toContain('You reached a winning position in 4 games but won 2')
    expect(weekTemplate({ ...week, gamesAnalysed: 0 })).toContain('Import your games')
  })
})

describe('move check', () => {
  it('finds unmistakable moves and ignores bare squares', () => {
    expect(movesIn('After Nxf7+ and O-O, then exd5 and e8=Q#, the d5 square and Bb5 matter.')).toEqual([
      'Nxf7',
      'O-O',
      'exd5',
      'e8=Q',
      'Bb5',
    ])
  })

  it('flags moves the facts do not contain', () => {
    const game = facts()
    expect(allowedMoves(game).has('Qxf7')).toBe(true)
    expect(inventedMoves('3...Nf6 lost to Qxf7#; 3...g6 or even Qe7 would hold.', game)).toEqual(['Qe7'])
    expect(
      inventedMoves(
        'Play Nf3 every day.',
        weekFacts({
          name: 'A',
          ratingGoal: null,
          insights: {
            gamesAnalysed: 0,
            phases: [],
            weakestPhase: null,
            missedThemes: [],
            timeTrouble: null,
            conversion: null,
          },
          puzzleRating: null,
          plan: [],
        }),
      ),
    ).toEqual(['Nf3'])
  })
})
