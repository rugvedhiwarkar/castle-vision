import { describe, expect, it } from 'vitest'
import * as worker from '@/sw/strategy'
import { isFailedImport, isPageInstead, isShellCache, mayReload, RETRY_AFTER_MS } from './staleBuild'

describe('isFailedImport', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://castle.example/assets/PlanPage-B.js',
    'error loading dynamically imported module: https://castle.example/assets/PlanPage-B.js',
    'Importing a module script failed.',
    "'text/html' is not a valid JavaScript MIME type.",
    'Unable to preload CSS for /assets/PlanPage-B.css',
  ])('knows "%s"', (message) => {
    expect(isFailedImport(new TypeError(message))).toBe(true)
  })

  it('leaves the app\u2019s own errors alone', () => {
    expect(isFailedImport(new TypeError('Failed to fetch'))).toBe(false)
    expect(isFailedImport('dynamically imported module')).toBe(false)
  })
})

describe('mayReload', () => {
  it('reloads once, and again only after a while', () => {
    expect(mayReload(null, 1000)).toBe(true)
    expect(mayReload('1000', 1000 + RETRY_AFTER_MS - 1)).toBe(false)
    expect(mayReload('1000', 1000 + RETRY_AFTER_MS)).toBe(true)
    expect(mayReload('nonsense', 1000)).toBe(true)
  })
})

describe('the service worker\u2019s rules', () => {
  it('are repeated exactly', () => {
    expect(isShellCache(worker.shellCache('b1'))).toBe(true)
    expect(isShellCache(worker.DATA_CACHE)).toBe(false)
    for (const type of ['text/html; charset=utf-8', 'application/javascript', '']) {
      const response = { headers: new Headers({ 'content-type': type }) }
      expect(isPageInstead(response)).toBe(worker.isPageInstead(response))
    }
  })
})
