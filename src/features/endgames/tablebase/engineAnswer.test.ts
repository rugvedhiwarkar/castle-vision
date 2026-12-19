import { describe, expect, it } from 'vitest'
import type { EngineLine } from '@/features/analysis/engine'
import { TablebaseError, type TablebaseClient } from '@/lib/lichess/tablebase'
import { seededRng } from '@/lib/random'
import { chooseDefence } from '../playout/judge'
import { engineAnswer, scoreToWdl } from './engineAnswer'
import { createTablebase, type TablebaseAnswer } from './tablebase'

const cp = (value: number, move: string, rank = 1): EngineLine => ({
  rank,
  depth: 14,
  score: { kind: 'cp', value },
  pv: [move],
})

describe('scoreToWdl', () => {
  it('reads two pawns or more as a win, mates as wins and losses, the rest as a draw', () => {
    expect(scoreToWdl({ kind: 'cp', value: 250 }, 'white')).toBe(2)
    expect(scoreToWdl({ kind: 'cp', value: 250 }, 'black')).toBe(-2)
    expect(scoreToWdl({ kind: 'cp', value: 120 }, 'white')).toBe(0)
    expect(scoreToWdl({ kind: 'mate', moves: 3, winner: 'black' }, 'black')).toBe(2)
    expect(scoreToWdl({ kind: 'mate', moves: 0, winner: 'white' }, 'black')).toBe(-2)
  })
})

describe('engineAnswer', () => {
  // A rook ending with seven pawns: beyond every tablebase.
  const fen = '6k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 1'

  it('turns lines into results for the mover, best move first, unscored moves unknown', () => {
    const answer = engineAnswer(fen, [cp(320, 'a2a8'), cp(90, 'g1f1', 2)])
    expect(answer).toMatchObject({ source: 'engine', wdl: 2, dtm: null })
    expect(answer.moves[0]).toMatchObject({ uci: 'a2a8', san: 'Ra8#', wdl: 2, checkmate: true })
    expect(answer.moves.find((move) => move.uci === 'g1f1')?.wdl).toBe(0)
    expect(answer.moves.find((move) => move.uci === 'h2h3')?.wdl).toBeNull()
  })

  it('defends with the engine’s own first choice', () => {
    const black = '6k1/5ppp/8/8/8/7P/R4PP1/6K1 b - - 0 1'
    const answer = engineAnswer(black, [cp(-150, 'h7h6'), cp(-160, 'g7g6', 2), cp(-170, 'f7f6', 3)])
    for (let seed = 0; seed < 5; seed++) expect(chooseDefence(answer, seededRng(seed)).uci).toBe('h7h6')
  })
})

describe('the tablebase with an engine behind it', () => {
  const noTables = { analyse: async () => null }
  const engineSaid = {
    source: 'engine',
    wdl: 0,
    dtz: 0,
    dtm: null,
    checkmate: false,
    stalemate: false,
    moves: [],
  } as const
  const engine = async (): Promise<TablebaseAnswer> => ({ ...engineSaid, moves: [] })

  it('asks the engine directly beyond seven pieces', async () => {
    let lichessAsked = false
    const lichess: TablebaseClient = {
      lookup: async () => {
        lichessAsked = true
        throw new TablebaseError('unavailable')
      },
    }
    const tablebase = createTablebase({ prober: noTables, lichess, engine })
    expect((await tablebase.analyse('6k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 1')).source).toBe('engine')
    expect(lichessAsked).toBe(false)
  })

  it('falls back to the engine when Lichess cannot be reached', async () => {
    const lichess: TablebaseClient = {
      lookup: async () => {
        throw new TablebaseError('offline')
      },
    }
    const tablebase = createTablebase({ prober: noTables, lichess, engine })
    expect((await tablebase.analyse('6k1/6pp/8/8/8/8/R5PP/6K1 w - - 0 1')).source).toBe('engine')
  })
})
