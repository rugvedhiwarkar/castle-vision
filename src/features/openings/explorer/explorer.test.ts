import { describe, expect, it } from 'vitest'
import { INITIAL_FEN } from '@/lib/chess/position'
import type { Course } from '../course'
import { explorerPath, lineParam, replayLine } from './explorerLine'
import { buildRepertoireIndex, marksAt } from './repertoireIndex'

const course = (id: string, side: Course['side'], pgn: string): Course => ({
  id,
  title: id.toUpperCase(),
  side,
  category: 'openings',
  kind: 'repertoire',
  level: { min: 400, max: 3000 },
  tagline: '',
  description: '',
  chapters: [{ id: `${id}-1`, title: '', summary: '', pgn }],
})

describe('replayLine', () => {
  it('replays UCI moves from the start', () => {
    const line = replayLine('e2e4,e7e5,b1c3')
    expect(line.map((move) => move.san)).toEqual(['e4', 'e5', 'Nc3'])
    expect(line[0]?.fenBefore).toBe(INITIAL_FEN)
    expect(line[2]?.fenBefore).toBe(line[1]?.fenAfter)
  })

  it('stops at the first bad move', () => {
    expect(replayLine('e2e4,e2e4,b1c3').map((move) => move.san)).toEqual(['e4'])
    expect(replayLine('e2e4,zz').map((move) => move.san)).toEqual(['e4'])
    expect(replayLine(null)).toEqual([])
    expect(replayLine('')).toEqual([])
  })

  it('writes lines back to the URL', () => {
    const line = replayLine('e2e4,e7e5')
    expect(lineParam(line)).toBe('e2e4,e7e5')
    expect(explorerPath(line)).toBe('/openings/explorer?moves=e2e4,e7e5')
    expect(explorerPath([])).toBe('/openings/explorer')
  })
})

describe('repertoire index', () => {
  const index = buildRepertoireIndex([
    course('vienna', 'white', '1. e4 e5 (1... c5 2. Nc3) 2. Nc3'),
    course('caro', 'black', '1. e4 c6 2. d4 d5'),
  ])

  it('marks the moves a course plays and the replies it prepares', () => {
    const start = marksAt(index, INITIAL_FEN)
    expect(start.get('e2e4')).toEqual([
      { courseId: 'vienna', courseTitle: 'VIENNA', kind: 'yours' },
      { courseId: 'caro', courseTitle: 'CARO', kind: 'prepared' },
    ])
    const afterE4 = marksAt(index, replayLine('e2e4')[0]?.fenAfter ?? '')
    expect([...afterE4.keys()].toSorted()).toEqual(['c7c5', 'c7c6', 'e7e5'])
    expect(afterE4.get('c7c6')).toEqual([{ courseId: 'caro', courseTitle: 'CARO', kind: 'yours' }])
    expect(afterE4.get('e7e5')).toEqual([{ courseId: 'vienna', courseTitle: 'VIENNA', kind: 'prepared' }])
  })

  it('knows nothing about positions outside the courses', () => {
    expect(marksAt(index, replayLine('d2d4')[0]?.fenAfter ?? '').size).toBe(0)
  })
})
