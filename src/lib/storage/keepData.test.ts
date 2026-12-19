import { describe, expect, it, vi } from 'vitest'
import { requestPersistence, storageRisk } from './keepData'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const MAC_FIREFOX = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0'
const WINDOWS_EDGE =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'

const tab = (userAgent: string, maxTouchPoints = 0) => ({ userAgent, maxTouchPoints, standalone: false })

describe('storageRisk', () => {
  it('flags every browser on iPhone and iPad, since all of them are WebKit', () => {
    expect(storageRisk(tab(IPHONE, 5))).toBe('ios')
    expect(storageRisk(tab(IPHONE_CHROME, 5))).toBe('ios')
  })

  it('recognises an iPad that calls itself a Mac by its touch screen', () => {
    expect(storageRisk(tab(MAC_SAFARI, 5))).toBe('ios')
  })

  it('flags Safari on a Mac', () => {
    expect(storageRisk(tab(MAC_SAFARI))).toBe('mac-safari')
  })

  it('leaves other browsers alone', () => {
    for (const agent of [MAC_CHROME, MAC_FIREFOX, WINDOWS_EDGE, ANDROID_CHROME])
      expect(storageRisk(tab(agent))).toBeNull()
  })

  it('leaves the installed app alone, which keeps its own storage', () => {
    expect(storageRisk({ userAgent: IPHONE, maxTouchPoints: 5, standalone: true })).toBeNull()
    expect(storageRisk({ userAgent: MAC_SAFARI, maxTouchPoints: 0, standalone: true })).toBeNull()
  })
})

describe('requestPersistence', () => {
  it('does not ask again once storage is persistent', async () => {
    const persist = vi.fn<() => Promise<boolean>>(async () => true)
    expect(await requestPersistence({ persisted: async () => true, persist })).toBe(true)
    expect(persist).not.toHaveBeenCalled()
  })

  it("reports the browser's answer", async () => {
    expect(await requestPersistence({ persisted: async () => false, persist: async () => true })).toBe(true)
    expect(await requestPersistence({ persisted: async () => false, persist: async () => false })).toBe(false)
  })

  it('fails soft where the browser has no such API or refuses', async () => {
    expect(await requestPersistence(undefined)).toBe(false)
    expect(await requestPersistence({})).toBe(false)
    expect(
      await requestPersistence({
        persist: async () => {
          throw new Error('denied')
        },
      }),
    ).toBe(false)
  })
})
