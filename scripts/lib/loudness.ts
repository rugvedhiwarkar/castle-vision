/**
 * Brings every recording to the same speech loudness, so one bubble never sounds louder
 * than the next: each Gemini request comes back at its own level.
 *
 * Loudness is the RMS of the frames that hold speech (within 40 dB of the loudest frame), so
 * pauses do not make a line with long silences sound quieter. The gain is capped so peaks
 * stay below `ceiling` instead of clipping.
 */

/** Speech level in dB relative to full scale; -20 leaves headroom for peaks. */
export const TARGET_DBFS = -20
const FRAME_SECONDS = 0.02
const SPEECH_RANGE_DB = 40

/** Mean power of each consecutive frame of `seconds` (the last frame may be shorter). */
export function framePowers(samples: Float32Array, sampleRate: number, seconds = FRAME_SECONDS): number[] {
  const frame = Math.max(1, Math.round(sampleRate * seconds))
  const powers: number[] = []
  for (let start = 0; start < samples.length; start += frame) {
    const end = Math.min(samples.length, start + frame)
    let sum = 0
    for (let i = start; i < end; i += 1) sum += (samples[i] ?? 0) ** 2
    powers.push(sum / (end - start))
  }
  return powers
}

/** The RMS level of the speech in `samples`, in dBFS (-Infinity for silence). */
export function speechLevel(samples: Float32Array, sampleRate: number): number {
  const powers = framePowers(samples, sampleRate)
  const loudest = Math.max(0, ...powers)
  if (loudest === 0) return -Infinity
  const floor = loudest * 10 ** (-SPEECH_RANGE_DB / 10)
  const speech = powers.filter((power) => power >= floor)
  return 10 * Math.log10(speech.reduce((total, power) => total + power, 0) / speech.length)
}

export function levelLoudness(
  samples: Float32Array,
  sampleRate: number,
  targetDbfs = TARGET_DBFS,
  ceiling = 0.95,
): Float32Array {
  const level = speechLevel(samples, sampleRate)
  if (!Number.isFinite(level)) return samples
  const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0)
  const gain = Math.min(10 ** ((targetDbfs - level) / 20), ceiling / peak)
  return samples.map((sample) => sample * gain)
}
