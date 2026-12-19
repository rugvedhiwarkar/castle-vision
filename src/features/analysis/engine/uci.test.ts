import { describe, expect, it } from 'vitest'
import { goCommand, parseBestMove, parseInfo } from './uci'

describe('parseInfo', () => {
  it('reads a full evaluation line', () => {
    const line =
      'info depth 18 seldepth 24 multipv 2 score cp 34 nodes 123456 nps 654321 hashfull 12 tbhits 0 time 189 pv e2e4 e7e5 g1f3'
    expect(parseInfo(line, 'white')).toEqual({
      rank: 2,
      depth: 18,
      score: { kind: 'cp', value: 34 },
      pv: ['e2e4', 'e7e5', 'g1f3'],
      nodes: 123456,
      nps: 654321,
    })
  })

  it("turns Black's centipawn score into White's point of view", () => {
    expect(parseInfo('info depth 10 score cp 50 pv e7e5', 'black')?.score).toEqual({ kind: 'cp', value: -50 })
    expect(parseInfo('info depth 10 score cp 0 pv e7e5', 'black')?.score).toEqual({ kind: 'cp', value: 0 })
  })

  it('names the winner of a forced mate', () => {
    expect(parseInfo('info depth 5 score mate 3 pv d1h5', 'white')?.score).toEqual({
      kind: 'mate',
      moves: 3,
      winner: 'white',
    })
    expect(parseInfo('info depth 5 score mate -2 pv g8f6', 'black')?.score).toEqual({
      kind: 'mate',
      moves: 2,
      winner: 'white',
    })
    expect(parseInfo('info depth 5 score mate 1 pv d8h4', 'black')?.score).toEqual({
      kind: 'mate',
      moves: 1,
      winner: 'black',
    })
  })

  it('treats "mate 0" as the side to move having been mated', () => {
    expect(parseInfo('info depth 0 score mate 0', 'white')).toEqual({
      rank: 1,
      depth: 0,
      score: { kind: 'mate', moves: 0, winner: 'black' },
      pv: [],
      nodes: null,
      nps: null,
    })
  })

  it('skips progress lines, strings and provisional bound scores', () => {
    expect(parseInfo('info depth 12 currmove e2e4 currmovenumber 1', 'white')).toBeNull()
    expect(parseInfo('info string NNUE evaluation using nn-61e7af4bb97d.nnue', 'white')).toBeNull()
    expect(parseInfo('info depth 14 score cp 40 lowerbound nodes 10 pv e2e4', 'white')).toBeNull()
    expect(parseInfo('info depth 14 score cp 40 upperbound nodes 10 pv e2e4', 'white')).toBeNull()
    expect(parseInfo('bestmove e2e4', 'white')).toBeNull()
    expect(parseInfo('info depth 3 score wdl 500 400 100', 'white')).toBeNull()
  })
})

describe('parseBestMove', () => {
  it('reads the move, with or without a ponder move', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4')
    expect(parseBestMove('bestmove e7e8q')).toBe('e7e8q')
  })

  it('returns null when there is no legal move', () => {
    expect(parseBestMove('bestmove (none)')).toBeNull()
  })

  it('ignores other lines', () => {
    expect(parseBestMove('info depth 1 score cp 0 pv e2e4')).toBeUndefined()
    expect(parseBestMove('readyok')).toBeUndefined()
  })
})

describe('goCommand', () => {
  it('combines the given limits', () => {
    expect(goCommand({ depth: 20 })).toBe('go depth 20')
    expect(goCommand({ depth: 20, movetime: 1500 })).toBe('go depth 20 movetime 1500')
    expect(goCommand({ nodes: 1_000_000 })).toBe('go nodes 1000000')
    expect(goCommand({ infinite: true })).toBe('go infinite')
  })

  it('refuses a search without a limit', () => {
    expect(() => goCommand({})).toThrow(RangeError)
  })
})
