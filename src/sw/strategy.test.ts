import { describe, expect, it } from 'vitest'
import { DATA_CACHE, isPageInstead, shellCache, staleShellCaches, strategyFor } from './strategy'

const ORIGIN = 'https://castle.example'
const get = (path: string, mode = 'cors') => ({ url: `${ORIGIN}${path}`, method: 'GET', mode })

describe('strategyFor', () => {
  it('serves pages from the network, falling back to the app shell', () => {
    expect(strategyFor(get('/games/abc', 'navigate'), ORIGIN)).toBe('navigation')
  })

  it('leaves the community server to the network, sign-in redirects included', () => {
    expect(strategyFor(get('/api/auth/discord/start?profile=x', 'navigate'), ORIGIN)).toBe('network')
    expect(strategyFor(get('/api/me'), ORIGIN)).toBe('network')
  })

  it('keeps built code once cached, since its names change with its content', () => {
    expect(strategyFor(get('/assets/index-B3x9kQ2z.js'), ORIGIN)).toBe('cache-first')
  })

  it('caches versioned data for good and refreshes the rest in the background', () => {
    expect(strategyFor(get('/data/puzzles.v2.json'), ORIGIN)).toBe('cache-first')
    expect(strategyFor(get('/engines/stockfish-19-lite-single.wasm?v=ee4f115bdb2d'), ORIGIN)).toBe(
      'cache-first',
    )
    expect(strategyFor(get('/pieces/maestro/wK.svg'), ORIGIN)).toBe('stale-while-revalidate')
    expect(strategyFor(get('/manifest.webmanifest'), ORIGIN)).toBe('stale-while-revalidate')
  })

  it('keeps tablebase files for good, since their content is fixed', () => {
    expect(strategyFor(get('/tablebase/KRPvKR.rtbw'), ORIGIN)).toBe('cache-first')
  })

  it('leaves other sites, writes, the Maia model and the dev server alone', () => {
    expect(strategyFor({ ...get('/x'), url: 'https://lichess.org/api/puzzle' }, ORIGIN)).toBe('network')
    expect(strategyFor({ ...get('/data/x.json'), method: 'POST' }, ORIGIN)).toBe('network')
    expect(strategyFor(get('/models/maia3.onnx?v=405bf76c1572'), ORIGIN)).toBe('network')
    expect(strategyFor(get('/src/main.tsx'), ORIGIN)).toBe('network')
  })

  it('respects a base path', () => {
    expect(strategyFor(get('/castle/assets/app-1234abcd.js'), ORIGIN, '/castle/')).toBe('cache-first')
  })
})

const answer = (type?: string) => ({ headers: new Headers(type ? { 'content-type': type } : {}) })

describe('isPageInstead', () => {
  it('tells the app page a host sends for a missing file from the file', () => {
    expect(isPageInstead(answer('text/html; charset=utf-8'))).toBe(true)
    expect(isPageInstead(answer('application/javascript'))).toBe(false)
    expect(isPageInstead(answer())).toBe(false)
  })
})

describe('caches', () => {
  it('names one shell cache per build and drops the old ones, keeping data', () => {
    const current = shellCache('b2')
    expect(
      staleShellCaches(
        [shellCache('b1'), current, DATA_CACHE, 'castle-vision-models', 'castle-vision-explorer-v1'],
        current,
      ),
    ).toEqual(['castle-vision-shell-b1'])
  })
})

describe('versioned file names', () => {
  it('treats only hex content hashes as permanent, not ordinary names', () => {
    expect(strategyFor(get('/boards/blue-marble-light.jpg'), ORIGIN)).toBe('stale-while-revalidate')
    expect(strategyFor(get('/audio/coach/0060e7a23d3fbca4.json'), ORIGIN)).toBe('cache-first')
    expect(strategyFor(get('/audio/coach/manifest.json'), ORIGIN)).toBe('stale-while-revalidate')
  })
})
