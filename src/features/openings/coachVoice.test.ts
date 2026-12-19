import { describe, expect, it, vi } from 'vitest'
import { decodeVoiceClip, decodeVoiceManifest, loadVoiceManifest, SILENT } from './coachVoice'

const MANIFEST = {
  version: 3,
  voice: { id: 'Bodi', style: 'calm and encouraging' },
  lines: { 'Your move. What do you play?': '0123456789abcdef.json' },
}

describe('voice manifest', () => {
  it('finds the recording of a line', () => {
    const manifest = decodeVoiceManifest(MANIFEST, '/audio/coach/')
    expect(manifest.size).toBe(1)
    expect(manifest.urlOf('Your move. What do you play?')).toBe('/audio/coach/0123456789abcdef.json')
    expect(manifest.urlOf('Unrecorded line')).toBeUndefined()
  })

  it('rejects malformed manifests', () => {
    expect(() => decodeVoiceManifest({ ...MANIFEST, lines: { a: '../secret.json' } })).toThrow(/Invalid/)
    expect(() => decodeVoiceManifest({ ...MANIFEST, version: 2 })).toThrow(/expected 3/i)
  })

  it('is silent when no recordings were built', async () => {
    const missing = vi.fn<typeof fetch>(async () => new Response('', { status: 404 }))
    expect(await loadVoiceManifest(missing)).toBe(SILENT)
    expect(SILENT.urlOf('anything')).toBeUndefined()
  })
})

describe('decodeVoiceClip', () => {
  it('unpacks the MP3 bytes', () => {
    const bytes = new Uint8Array(decodeVoiceClip({ mp3: btoa('ID3\u0004') }))
    expect([...bytes]).toEqual([73, 68, 51, 4])
  })

  it('rejects files without audio', () => {
    expect(() => decodeVoiceClip({})).toThrow(/mp3/)
  })
})
