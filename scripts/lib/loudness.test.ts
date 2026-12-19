import { describe, expect, it } from 'vitest'
import { levelLoudness, speechLevel, TARGET_DBFS } from './loudness.ts'

const RATE = 1_000

/** A tone at `amplitude` for `seconds`, then as long again in silence. */
function speechWithPause(amplitude: number, seconds = 1): Float32Array {
  const samples = new Float32Array(2 * seconds * RATE)
  for (let i = 0; i < seconds * RATE; i += 1) samples[i] = amplitude * Math.sin((2 * Math.PI * 50 * i) / RATE)
  return samples
}

describe('speechLevel', () => {
  it('measures the speech, not the pauses', () => {
    // A sine at amplitude 1 has an RMS of 1/√2, about -3 dBFS, however long the pause after it.
    expect(speechLevel(speechWithPause(1, 1), RATE)).toBeCloseTo(-3.01, 1)
    expect(speechLevel(speechWithPause(1, 3), RATE)).toBeCloseTo(-3.01, 1)
  })

  it('is -Infinity for silence', () => {
    expect(speechLevel(new Float32Array(100), RATE)).toBe(-Infinity)
  })
})

describe('levelLoudness', () => {
  it('brings quiet and loud takes to the same level', () => {
    const quiet = levelLoudness(speechWithPause(0.02), RATE)
    const loud = levelLoudness(speechWithPause(0.5), RATE)
    expect(speechLevel(quiet, RATE)).toBeCloseTo(TARGET_DBFS, 1)
    expect(speechLevel(loud, RATE)).toBeCloseTo(TARGET_DBFS, 1)
  })

  it('never pushes peaks past the ceiling', () => {
    const spiky = speechWithPause(0.01)
    spiky[10] = 0.9
    const levelled = levelLoudness(spiky, RATE)
    expect(Math.max(...levelled.map(Math.abs))).toBeLessThanOrEqual(0.95 + 1e-6)
  })

  it('leaves silence alone', () => {
    const silence = new Float32Array(100)
    expect(levelLoudness(silence, RATE)).toBe(silence)
  })
})
