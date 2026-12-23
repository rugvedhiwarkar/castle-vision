import { describe, expect, it } from 'vitest'
import { cueSeconds, filmFrames, FPS, glide, playedMoves, type Shot } from './boardFilm.ts'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('glide', () => {
  it('moves only the piece that moved', () => {
    const [after] = playedMoves(START, 'Nf3')
    const half = glide(START, after?.fen ?? '', 0.5)
    expect(half).toHaveLength(32)
    expect(half.at(-1)).toEqual({ name: 'wN', x: 5.5, y: 6 })
  })

  it('moves king and rook together when castling', () => {
    const fen = '4k3/8/8/8/8/8/8/4K2R w K - 0 1'
    const [after] = playedMoves(fen, 'O-O')
    const names = glide(fen, after?.fen ?? '', 0.5)
      .filter(({ x }) => !Number.isInteger(x) || x === 5 || x === 6)
      .map(({ name }) => name)
    expect(names.toSorted()).toEqual(['wK', 'wR'])
  })

  it('keeps a taken piece until the move ends', () => {
    const fen = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1'
    const [after] = playedMoves(fen, 'exd5')
    expect(glide(fen, after?.fen ?? '', 0.5).map(({ name }) => name)).toContain('bP')
    expect(glide(fen, after?.fen ?? '', 1).map(({ name }) => name)).not.toContain('bP')
  })
})

describe('filmFrames', () => {
  const [e4] = playedMoves(START, 'e4')
  const shots: Shot[] = [
    { at: 0, fen: START, title: 'A' },
    { at: 1, fen: e4?.fen ?? '', title: 'A' },
    { at: 2, fen: START, title: 'B', cut: true },
  ]

  it('lasts exactly as long as the film', () => {
    const total = filmFrames(shots, 3.5).reduce((sum, { frames }) => sum + frames, 0)
    expect(total).toBe(3.5 * FPS)
  })

  it('glides to the next move and cuts to another position', () => {
    const frames = filmFrames(shots, 3)
    expect(frames.filter(({ shot }) => shot.at === 1).length).toBeGreaterThan(1)
    expect(frames.filter(({ shot }) => shot.at === 2)).toHaveLength(1)
  })
})

describe('cueSeconds', () => {
  const captions = [
    { start: 0, end: 1, text: 'One two' },
    { start: 3, end: 5, text: 'and three' },
  ]

  it('finds a phrase inside the caption that says it, pauses included', () => {
    expect(cueSeconds(captions, 'and')).toBe(3)
    expect(cueSeconds(captions, 'three')).toBeCloseTo(3 + (2 * 4) / 9)
  })

  it('refuses words nobody says', () => {
    expect(() => cueSeconds(captions, 'four')).toThrow(/not in the narration/)
  })
})
