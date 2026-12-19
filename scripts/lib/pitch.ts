/**
 * The typical pitch of a recording, to measure how much the coach's voice drifts from one
 * bubble to the next: a speaker's median pitch hardly moves between sentences said in the
 * same tone, so differences of more than a few hertz are heard as a change of tone.
 */
import { framePowers, speechLevel } from './loudness.ts'

const FRAME_SECONDS = 0.04
/** A man's speaking voice; the coach's lies around 100 Hz. */
const LOWEST_HZ = 70
const HIGHEST_HZ = 300
/** Frames this far below the speech level are too quiet to measure. */
const VOICED_WITHIN_DB = 15
/** How periodic a frame must be (normalised autocorrelation) to count as voiced. */
const MIN_PERIODICITY = 0.5

/** Median fundamental frequency of the voiced frames, in Hz (0 when none is voiced). */
export function medianPitch(samples: Float32Array, sampleRate: number): number {
  const frame = Math.round(sampleRate * FRAME_SECONDS)
  const level = speechLevel(samples, sampleRate)
  const threshold = 10 ** ((level - VOICED_WITHIN_DB) / 10)
  const powers = framePowers(samples, sampleRate, FRAME_SECONDS)
  const shortest = Math.floor(sampleRate / HIGHEST_HZ)
  const longest = Math.ceil(sampleRate / LOWEST_HZ)
  const pitches: number[] = []
  for (const [index, power] of powers.entries()) {
    const start = index * frame
    if (power < threshold || start + frame > samples.length) continue
    let energy = 0
    for (let i = start; i < start + frame; i += 1) energy += (samples[i] ?? 0) ** 2
    let best = 0
    let bestLag = 0
    for (let lag = shortest; lag <= longest; lag += 1) {
      let correlation = 0
      for (let i = start; i < start + frame - lag; i += 1)
        correlation += (samples[i] ?? 0) * (samples[i + lag] ?? 0)
      if (correlation > best) {
        best = correlation
        bestLag = lag
      }
    }
    if (bestLag > 0 && best / energy > MIN_PERIODICITY) pitches.push(sampleRate / bestLag)
  }
  pitches.sort((a, b) => a - b)
  return pitches[Math.floor(pitches.length / 2)] ?? 0
}
