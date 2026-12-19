import { describe, expect, it } from 'vitest'
import { applySan, INITIAL_FEN, positionKey } from '@/lib/chess/position'
import { decodeOpeningNames, deepestName } from './openingNames'

const play = (sans: string[]): string[] => {
  const fens: string[] = []
  let fen = INITIAL_FEN
  for (const san of sans) {
    fen = applySan(fen, san)?.fen ?? ''
    fens.push(fen)
  }
  return fens
}

const [afterE4, afterE5, afterNc3, afterNf6, afterF4] = play(['e4', 'e5', 'Nc3', 'Nf6', 'f4'])

const names = decodeOpeningNames({
  version: 1,
  source: 'test',
  entries: [
    [positionKey(afterE4 ?? ''), 'B00', "King's Pawn Game"],
    [positionKey(afterNc3 ?? ''), 'C25', 'Vienna Game'],
    [positionKey(afterF4 ?? ''), 'C26', 'Vienna Game: Vienna Gambit'],
  ],
})

describe('opening names', () => {
  it('looks names up by position, ignoring move counters', () => {
    const differentCounters = (afterNc3 ?? '').replace(/ \d+ \d+$/, ' 7 30')
    expect(names.at(differentCounters)).toEqual({ eco: 'C25', name: 'Vienna Game' })
    expect(names.at(afterE5 ?? '')).toBeUndefined()
  })

  it('finds the deepest named position along a line', () => {
    const line = play(['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5'])
    expect(deepestName(names, line)?.name).toBe('Vienna Game: Vienna Gambit')
    expect(deepestName(names, [afterE4 ?? '', afterE5 ?? '', afterNc3 ?? '', afterNf6 ?? ''])?.name).toBe(
      'Vienna Game',
    )
    expect(deepestName(names, [])).toBeUndefined()
  })

  it('rejects malformed files', () => {
    expect(() => decodeOpeningNames({ version: 2, source: 'x', entries: [] })).toThrow(/expected 1/i)
    expect(() => decodeOpeningNames({ version: 1, source: 'x', entries: [['k', 'A00']] })).toThrow(/entries/)
  })
})
