import type { Config } from 'chessground/config'
import { describe, expect, it } from 'vitest'
import { withoutUnchangedPosition } from './positionUpdate'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

describe('withoutUnchangedPosition', () => {
  it('leaves the position out when the board already shows it, so drawn arrows survive', () => {
    const config: Config = { fen: START, highlight: { custom: new Map([['e4', 'square--mark-green']]) } }
    expect(withoutUnchangedPosition(config, START)).toEqual({ highlight: config.highlight })
  })

  it('passes a new position through, which clears the arrows of the old one', () => {
    const config = { fen: AFTER_E4, turnColor: 'black' as const }
    expect(withoutUnchangedPosition(config, START)).toBe(config)
    expect(withoutUnchangedPosition(config, null)).toBe(config)
  })

  it('changes nothing in an update without a position', () => {
    const config = { check: true }
    expect(withoutUnchangedPosition(config, START)).toBe(config)
  })
})
