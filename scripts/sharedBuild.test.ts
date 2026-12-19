import { describe, expect, it } from 'vitest'
import { privatePaths, requiredPaths } from '../vite.shared.ts'

const MAIA = { VITE_MAIA_URL: 'https://example.org/maia3.onnx' }

describe('privatePaths', () => {
  it('leaves out personal-use piece sets, voice samples and full-strength Stockfish', () => {
    const paths = privatePaths({})
    expect(paths).toContain('pieces/alpha')
    expect(paths).not.toContain('pieces/cburnett')
    expect(paths).toContain('voice-samples')
    expect(paths).toContain('voice-compare')
    expect(paths).toContain('engines/stockfish-19-single.wasm')
    expect(paths).not.toContain('engines/stockfish-19-lite-single.wasm')
  })

  it('leaves out the Maia model only when it is downloaded from elsewhere', () => {
    expect(privatePaths({})).not.toContain('models')
    expect(privatePaths(MAIA)).toContain('models')
  })
})

describe('requiredPaths', () => {
  it('requires the served tablebase and the lite engine', () => {
    const paths = requiredPaths(MAIA)
    expect(paths).toEqual(expect.arrayContaining(['tablebase/KQvK.rtbw', 'tablebase/KRPvKR.rtbz']))
    expect(paths).toContain('engines/stockfish-19-lite-single.wasm')
  })

  it('requires the Maia model only when the build carries it', () => {
    expect(requiredPaths({})).toContain('models/maia3.onnx')
    expect(requiredPaths(MAIA)).not.toContain('models/maia3.onnx')
  })

  it('never requires what it leaves out', () => {
    const left = privatePaths({})
    expect(requiredPaths({}).filter((path) => left.some((out) => path.startsWith(out)))).toEqual([])
  })
})
