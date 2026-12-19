import { describe, expect, it } from 'vitest'
import { markClass, splitCircles, toggleMarks } from './squareMarks'

describe('splitCircles', () => {
  it('separates right-clicked squares from arrows', () => {
    const { circles, others } = splitCircles([
      { orig: 'e4', brush: 'green' },
      { orig: 'g1', dest: 'f3', brush: 'green' },
    ])
    expect(circles).toEqual([{ orig: 'e4', brush: 'green' }])
    expect(others).toEqual([{ orig: 'g1', dest: 'f3', brush: 'green' }])
  })
})

describe('toggleMarks', () => {
  it('marks a square, recolours it, and clears it when clicked again in the same colour', () => {
    let marks = toggleMarks(new Map(), [{ orig: 'e4', brush: 'green' }])
    expect([...marks]).toEqual([['e4', 'green']])
    marks = toggleMarks(marks, [{ orig: 'e4', brush: 'red' }])
    expect([...marks]).toEqual([['e4', 'red']])
    marks = toggleMarks(marks, [{ orig: 'e4', brush: 'red' }])
    expect(marks.size).toBe(0)
  })

  it('ignores invalid squares and treats unknown brushes as the default colour', () => {
    const marks = toggleMarks(new Map(), [
      { orig: 'z9', brush: 'green' },
      { orig: 'a1', brush: 'paleGrey' },
    ])
    expect([...marks]).toEqual([['a1', 'green']])
    expect(markClass('blue')).toBe('square--mark-blue')
  })
})
