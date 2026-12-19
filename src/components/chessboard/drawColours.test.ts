import { describe, expect, it } from 'vitest'
import { brushFor, redraw } from './drawColours'

const keys = (held: string) => ({
  shift: held.includes('shift'),
  ctrl: held.includes('ctrl'),
  alt: held.includes('alt'),
})

describe('brushFor', () => {
  it('gives each of the six key combinations its own colour', () => {
    expect(brushFor(keys(''))).toBe('green')
    expect(brushFor(keys('shift'))).toBe('red')
    expect(brushFor(keys('alt'))).toBe('blue')
    expect(brushFor(keys('alt shift'))).toBe('yellow')
    expect(brushFor(keys('ctrl'))).toBe('purple')
    expect(brushFor(keys('alt ctrl'))).toBe('pink')
  })

  it('reads Ctrl before Shift', () => {
    expect(brushFor(keys('ctrl shift'))).toBe('purple')
    expect(brushFor(keys('alt ctrl shift'))).toBe('pink')
  })
})

const arrow = (brush: string) => ({ orig: 'g1', dest: 'f3', brush })
const other = { orig: 'e2', dest: 'e4', brush: 'green' }

describe('redraw', () => {
  it('draws a new arrow in the colour of the keys held, not chessground’s', () => {
    // Ctrl: chessground drew red, as for Shift.
    expect(redraw([other], [other, arrow('red')], 'purple')).toEqual([other, arrow('purple')])
  })

  it('removes an arrow drawn again in the same colour', () => {
    // chessground saw red over purple and replaced it; the player meant to remove it.
    expect(redraw([other, arrow('purple')], [other, arrow('red')], 'purple')).toEqual([other])
    expect(redraw([arrow('green')], [], 'green')).toEqual([])
  })

  it('recolours an arrow drawn again in another colour', () => {
    // chessground removed the red arrow (Shift again, to its eyes); Ctrl meant purple.
    expect(redraw([other, arrow('red')], [other], 'purple')).toEqual([other, arrow('purple')])
  })

  it('leaves the list alone when nothing changed', () => {
    expect(redraw([other], [other], 'blue')).toEqual([other])
  })
})
