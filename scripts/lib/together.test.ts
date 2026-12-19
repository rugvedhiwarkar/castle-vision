import { describe, expect, it, vi } from 'vitest'
import type { GeminiVoice, Speech } from './gemini.ts'
import { groupTexts, speakTogether, type Speak } from './together.ts'

const RATE = 8_000
const VOICE: GeminiVoice = { id: 'Bodi', style: '' }

/** A take of `parts` (separated by `<long pause>`): a tone per part, 50 ms per character. */
function take(text: string, gapSeconds: number): Speech {
  const parts = text.split(' <long pause> ')
  const tone = (length: number) =>
    Float32Array.from({ length }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 110 * i) / RATE))
  const gap = new Float32Array(Math.round(gapSeconds * RATE))
  const pieces = parts.flatMap((part, i) => {
    const spoken = tone(Math.round(part.length * 0.05 * RATE))
    return i > 0 ? [gap, spoken] : [spoken]
  })
  const samples = new Float32Array(pieces.reduce((total, piece) => total + piece.length, 0))
  pieces.reduce((offset, piece) => (samples.set(piece, offset), offset + piece.length), 0)
  return { samples, sampleRate: RATE }
}

describe('speakTogether', () => {
  it('speaks a group in one request and cuts it into one clip per text', async () => {
    const speak = vi.fn<Speak>(async (text) => take(text, 0.8))
    const clips = await speakTogether(speak, ['Knight to f3.', 'Good.', 'Now castle.'], VOICE)
    expect(speak).toHaveBeenCalledTimes(1)
    expect(speak.mock.calls[0]?.[0]).toBe('Knight to f3. <long pause> Good. <long pause> Now castle.')
    expect(clips.map((clip) => Math.round((clip.samples.length / RATE) * 100) / 100)).toEqual([
      0.77, 0.49, 0.67,
    ])
  })

  it('halves a group whose take cannot be cut cleanly', async () => {
    // Takes of more than two texts come back with breaks too short to trust.
    const speak = vi.fn<Speak>(async (text) => take(text, text.split('<long pause>').length > 2 ? 0.1 : 0.8))
    const failed = vi.fn<(texts: readonly string[], error: Error) => void>()
    const texts = ['One two.', 'Three four.', 'Five six.', 'Seven.']
    const clips = await speakTogether(speak, texts, VOICE, failed)
    expect(clips).toHaveLength(4)
    expect(speak.mock.calls.map(([text]) => text)).toEqual([
      'One two. <long pause> Three four. <long pause> Five six. <long pause> Seven.',
      'One two. <long pause> Three four.',
      'Five six. <long pause> Seven.',
    ])
    expect(failed).toHaveBeenCalledOnce()
  })

  it('speaks a clip that fails the word check again on its own', async () => {
    const speak = vi.fn<Speak>(async (text) => take(text, 0.8))
    const failed = vi.fn<(text: string) => void>()
    // The check rejects the clip cut for "Good." the first time it sees it.
    let seen = 0
    const clip = vi.fn<(clip: Speech, text: string) => Promise<boolean>>(
      async (_, text) => text !== 'Good.' || seen++ > 0,
    )
    const clips = await speakTogether(speak, ['Knight to f3.', 'Good.', 'Now castle.'], VOICE, undefined, {
      clip,
      onCheckFailed: failed,
    })
    expect(clips).toHaveLength(3)
    expect(speak.mock.calls.map(([text]) => text)).toEqual([
      'Knight to f3. <long pause> Good. <long pause> Now castle.',
      'Good.',
    ])
    expect(failed).toHaveBeenCalledWith('Good.')
  })

  it('keeps an unclear cut when every clip passes the word check', async () => {
    // Three equal tones with equal gaps: either inner gap could be the break between two texts.
    const ambiguous = take(
      `${'x'.repeat(20)} <long pause> ${'x'.repeat(20)} <long pause> ${'x'.repeat(20)}`,
      0.8,
    )
    const speak = vi.fn<Speak>(async (text) => (text.includes('<long pause>') ? ambiguous : take(text, 0.8)))
    const texts = ['x'.repeat(30), 'x'.repeat(30)]
    const clip = vi.fn<(clip: Speech, text: string) => Promise<boolean>>(async () => true)
    expect(await speakTogether(speak, texts, VOICE, undefined, { clip })).toHaveLength(2)
    expect(speak).toHaveBeenCalledTimes(1)
    // Without a word check, the same take is not trusted.
    speak.mockClear()
    await speakTogether(speak, texts, VOICE)
    expect(speak).toHaveBeenCalledTimes(3)
  })

  it('speaks the clips that failed again together, and keeps the rest', async () => {
    const speak = vi.fn<Speak>(async (text) => take(text, 0.8))
    const rejected = new Set(['Good.', 'Now castle.'])
    const clip = vi.fn<(clip: Speech, text: string) => Promise<boolean>>(
      async (_, text) => !rejected.delete(text),
    )
    const clips = await speakTogether(speak, ['Knight to f3.', 'Good.', 'Now castle.'], VOICE, undefined, {
      clip,
    })
    expect(clips).toHaveLength(3)
    expect(speak.mock.calls.map(([text]) => text)).toEqual([
      'Knight to f3. <long pause> Good. <long pause> Now castle.',
      'Good. <long pause> Now castle.',
    ])
  })

  it('speaks a single text on its own', async () => {
    const speak = vi.fn<Speak>(async (text) => take(text, 0.8))
    await speakTogether(speak, ['Castle.'], VOICE)
    expect(speak.mock.calls[0]?.[0]).toBe('Castle.')
  })
})

describe('groupTexts', () => {
  it('keeps the order and caps each group by count and length', () => {
    expect(groupTexts(['a', 'b', 'c', 'd', 'e'], 2, 100)).toEqual([['a', 'b'], ['c', 'd'], ['e']])
    expect(groupTexts(['aaaa', 'bbbb', 'cc', 'dddddddd'], 5, 8)).toEqual([
      ['aaaa', 'bbbb'],
      ['cc'],
      ['dddddddd'],
    ])
  })
})
