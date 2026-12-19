/**
 * Rendering a line with Kokoro-82M at a chosen tempo and pitch and cleaning it up, for
 * `npm run voice:samples`. (The lessons are recorded with Gemini: see ./gemini.ts.)
 *
 * Kokoro has no pitch control, so a deeper voice is made by resampling: stretching the
 * waveform by 1/pitch lowers its pitch (and formants) by that factor but also slows it
 * down, so Kokoro renders `tempo / pitch` times faster to come out at the wanted tempo.
 *
 * Clean-up, chosen by ear against an uncompressed render: a gentle 7 kHz high-cut removes
 * breathy hiss without muffling the voice, and a downward expander fades the quiet noise
 * between words to silence.
 *
 * The model runs at full precision, the reference the quantised builds were judged against
 * by ear. It is downloaded once (about 326 MB) and only ever used on the developer's machine.
 */
import { KokoroTTS } from 'kokoro-js'

export interface VoiceStyle {
  /** A Kokoro voice id, e.g. bm_george. */
  id: string
  /** Speaking rate relative to Kokoro's default. */
  tempo: number
  /** 1 keeps the voice's own pitch; 0.9 is about two semitones lower. */
  pitch: number
}

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX'

/** Loads Kokoro-82M (Apache-2.0) at full precision on the CPU. */
export const loadModel = (): Promise<KokoroTTS> =>
  KokoroTTS.from_pretrained(MODEL, { dtype: 'fp32', device: 'cpu' })

/** Silence between sentences, in seconds. */
const SENTENCE_GAP = 0.14
const HIGH_CUT_HZ = 7_000
/** Frames this far below the line's peak fade towards silence. */
const GATE_THRESHOLD_DB = -45

export const sentences = (text: string): string[] =>
  text
    .split(/(?<=[.!?:])\s+/)
    .map((part) => part.trim())
    .filter(Boolean)

/** Lowers pitch and tempo by `factor` with Catmull–Rom interpolation (smooth, cheap, good for speech). */
export function resample(samples: Float32Array, factor: number): Float32Array {
  if (factor === 1) return samples
  const length = Math.floor((samples.length - 1) / factor)
  const output = new Float32Array(length)
  const at = (i: number) => samples[Math.min(samples.length - 1, Math.max(0, i))] ?? 0
  for (let i = 0; i < length; i += 1) {
    const position = i * factor
    const index = Math.floor(position)
    const t = position - index
    const p0 = at(index - 1)
    const p1 = at(index)
    const p2 = at(index + 1)
    const p3 = at(index + 2)
    output[i] = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
  }
  return output
}

/** A 4th-order Butterworth-style low-pass: an RBJ biquad applied twice. */
export function lowPass(samples: Float32Array, sampleRate: number, cutoff: number): Float32Array {
  const w = (2 * Math.PI * cutoff) / sampleRate
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2)
  const cos = Math.cos(w)
  const a0 = 1 + alpha
  const b0 = (1 - cos) / 2 / a0
  const b1 = (1 - cos) / a0
  const a1 = (-2 * cos) / a0
  const a2 = (1 - alpha) / a0
  let output = samples
  for (let pass = 0; pass < 2; pass += 1) {
    const input = output
    output = new Float32Array(input.length)
    let x1 = 0
    let x2 = 0
    let y1 = 0
    let y2 = 0
    for (let i = 0; i < input.length; i += 1) {
      const x0 = input[i] ?? 0
      const y0 = b0 * x0 + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2
      output[i] = y0
      x2 = x1
      x1 = x0
      y2 = y1
      y1 = y0
    }
  }
  return output
}

/**
 * A downward expander over 10 ms frames: quiet frames (breaths, hiss) fade towards silence,
 * opening quickly when speech starts and closing slowly so word endings are not clipped.
 */
export function gate(samples: Float32Array, sampleRate: number, thresholdDb: number): Float32Array {
  const frame = Math.round(sampleRate * 0.01)
  const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0)
  const threshold = peak * 10 ** (thresholdDb / 20)
  const output = new Float32Array(samples.length)
  let gain = 1
  for (let start = 0; start < samples.length; start += frame) {
    const end = Math.min(samples.length, start + frame)
    let sum = 0
    for (let i = start; i < end; i += 1) sum += (samples[i] ?? 0) ** 2
    const rms = Math.sqrt(sum / (end - start))
    const target = rms >= threshold ? 1 : (rms / threshold) ** 2
    for (let i = start; i < end; i += 1) {
      gain += (target - gain) * (target > gain ? 0.02 : 0.002)
      output[i] = (samples[i] ?? 0) * gain
    }
  }
  return output
}

/** Renders `text` sentence by sentence, joined with short pauses, then cleans it up. */
export async function render(
  tts: KokoroTTS,
  text: string,
  style: VoiceStyle,
): Promise<{ samples: Float32Array; sampleRate: number }> {
  const parts: Float32Array[] = []
  let sampleRate = 24_000
  for (const sentence of sentences(text)) {
    // oxlint-disable-next-line no-await-in-loop -- one sentence at a time keeps CPU and memory use modest
    const audio = await tts.generate(sentence, { voice: style.id as never, speed: style.tempo / style.pitch })
    sampleRate = audio.sampling_rate
    parts.push(resample(audio.audio, style.pitch), new Float32Array(Math.round(SENTENCE_GAP * sampleRate)))
  }
  const joined = new Float32Array(parts.reduce((length, part) => length + part.length, 0))
  parts.reduce((offset, part) => {
    joined.set(part, offset)
    return offset + part.length
  }, 0)
  const samples = gate(lowPass(joined, sampleRate, HIGH_CUT_HZ), sampleRate, GATE_THRESHOLD_DB)
  return { samples, sampleRate }
}
