import { describe, expect, it } from 'vitest'
import { joinWithPauses, splitAtPauses, SplitError } from './pauses.ts'
import { medianPitch } from './pitch.ts'

const RATE = 8_000

/** Speech stand-ins: tones of the given lengths, separated by silences of the given lengths. */
function recording(
  parts: readonly (readonly [kind: 'tone' | 'gap', seconds: number])[],
  hz = 110,
): Float32Array {
  const chunks = parts.map(([kind, seconds]) => {
    const chunk = new Float32Array(Math.round(seconds * RATE))
    if (kind === 'tone') chunk.forEach((_, i) => (chunk[i] = 0.3 * Math.sin((2 * Math.PI * hz * i) / RATE)))
    return chunk
  })
  const all = new Float32Array(chunks.reduce((total, chunk) => total + chunk.length, 0))
  chunks.reduce((offset, chunk) => (all.set(chunk, offset), offset + chunk.length), 0)
  return all
}

const seconds = (clip: Float32Array) => clip.length / RATE

describe('splitAtPauses', () => {
  it('cuts at the breaks between bubbles, not the pauses inside them', () => {
    const samples = recording([
      ['gap', 0.2],
      ['tone', 1],
      ['gap', 0.2],
      ['tone', 1],
      ['gap', 0.8],
      ['tone', 2],
      ['gap', 0.8],
      ['tone', 1],
      ['gap', 0.3],
    ])
    const clips = splitAtPauses(samples, RATE, ['x'.repeat(42), 'x'.repeat(40), 'x'.repeat(20)])
    expect(clips.map((clip) => +seconds(clip).toFixed(2))).toEqual([2.44, 2.24, 1.24])
  })

  it('tells a pause inside a bubble from a break by the length of the texts', () => {
    // The pause inside the first bubble is as long as the break after it.
    const samples = recording([
      ['tone', 1],
      ['gap', 0.7],
      ['tone', 1],
      ['gap', 0.7],
      ['tone', 1],
    ])
    const clips = splitAtPauses(samples, RATE, ['x'.repeat(40), 'x'.repeat(20)])
    expect(clips.map((clip) => +seconds(clip).toFixed(2))).toEqual([2.82, 1.12])
  })

  it('refuses when two silences fit a break equally well', () => {
    const samples = recording([
      ['tone', 1],
      ['gap', 0.8],
      ['tone', 1],
      ['gap', 0.8],
      ['tone', 1],
    ])
    expect(() => splitAtPauses(samples, RATE, ['x'.repeat(30), 'x'.repeat(30)])).toThrow(/not clear-cut/)
  })

  it('refuses breaks too short to be sure of', () => {
    const samples = recording([
      ['tone', 1],
      ['gap', 0.2],
      ['tone', 1],
    ])
    expect(() => splitAtPauses(samples, RATE, ['x'.repeat(20), 'x'.repeat(20)])).toThrow(SplitError)
  })

  it('refuses a clip whose length does not fit its text', () => {
    const samples = recording([
      ['tone', 1],
      ['gap', 0.8],
      ['tone', 3],
    ])
    expect(() => splitAtPauses(samples, RATE, ['x'.repeat(20), 'x'.repeat(20)])).toThrow(/expected length/)
  })

  it('keeps the best cut when asked to trust it, for callers that check every clip', () => {
    const level = recording([
      ['tone', 1],
      ['gap', 0.8],
      ['tone', 1],
      ['gap', 0.8],
      ['tone', 1],
    ])
    expect(splitAtPauses(level, RATE, ['x'.repeat(30), 'x'.repeat(30)], { trustBestFit: true })).toHaveLength(
      2,
    )
    const uneven = recording([
      ['tone', 1],
      ['gap', 0.8],
      ['tone', 3],
    ])
    const clips = splitAtPauses(uneven, RATE, ['x'.repeat(20), 'x'.repeat(20)], { trustBestFit: true })
    expect(clips.map((clip) => +seconds(clip).toFixed(2))).toEqual([1.12, 3.12])
  })

  it('refuses when there are fewer parts than bubbles', () => {
    expect(() => splitAtPauses(recording([['tone', 2]]), RATE, ['a', 'b'])).toThrow(/0 clear breaks for 2/)
    expect(() => splitAtPauses(recording([['tone', 2]]), RATE, ['a', 'b'], { trustBestFit: true })).toThrow(
      SplitError,
    )
  })

  it('keeps a single bubble whole', () => {
    const samples = recording([['tone', 1]])
    expect(splitAtPauses(samples, RATE, ['a'])).toEqual([samples])
  })
})

describe('joinWithPauses', () => {
  it('puts a long pause between bubbles', () => {
    expect(joinWithPauses(['Knight to f3.', 'Good.'])).toBe('Knight to f3. <long pause> Good.')
  })
})

describe('medianPitch', () => {
  it('finds the pitch of a voiced recording', () => {
    expect(medianPitch(recording([['tone', 1]], 110), RATE)).toBeCloseTo(110, -1)
    expect(medianPitch(recording([['tone', 1]], 160), RATE)).toBeCloseTo(160, -1)
  })

  it('is 0 for silence', () => {
    expect(medianPitch(new Float32Array(RATE), RATE)).toBe(0)
  })
})
