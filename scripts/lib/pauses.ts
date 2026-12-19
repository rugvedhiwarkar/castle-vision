/**
 * Splits one recording of several bubbles, spoken with a long pause between them, back into
 * one clip per bubble. One request keeps the voice's tone steady across the bubbles; separate
 * requests each pick their own.
 *
 * The voice leaves a clear gap between bubbles, but a pause between two sentences of one
 * bubble can be as long, so length alone cannot tell them apart. Text length can: a bubble
 * takes about its share of the letters' speaking time. Each cut is therefore the silence that
 * best fits both, chosen for all cuts together. A split is trusted only when it is clear-cut:
 * every cut is a real break, moving any cut to another silence fits clearly worse, and each
 * clip's length fits its text. Anything else throws, so a bad split never reaches a lesson.
 */
import { framePowers, speechLevel } from './loudness.ts'

const FRAME_SECONDS = 0.01
/** Frames this far below the speech level count as silence. */
const SILENCE_BELOW_SPEECH_DB = 30
/** The shortest silence accepted between bubbles. */
const MIN_BREAK_SECONDS = 0.35
/** How far a clip's length may stray from its share of the text (sd of its log ratio). */
const LENGTH_SPREAD = 0.25
/** Weight of a silence's length (log-scaled) against the fit of the clip lengths. */
const BREAK_WEIGHT = 2
/** How much worse the best alternative for any one cut must fit. */
const MIN_MARGIN = 1
/** Silence kept at each end of a clip, so words are never clipped. */
const PADDING_SECONDS = 0.12
/** The range a clip's seconds per character may span, relative to the whole recording's. */
const PACE_RANGE = [0.6, 1.6] as const

export class SplitError extends Error {
  override name = 'SplitError'
}

interface Silence {
  start: number
  end: number
}

/** Silent runs strictly inside the speech, in frames. */
function innerSilences(silent: readonly boolean[]): Silence[] {
  const first = silent.indexOf(false)
  const last = silent.lastIndexOf(false)
  const runs: Silence[] = []
  let start: number | undefined
  for (let i = first; i <= last; i += 1) {
    if (silent[i] && start === undefined) start = i
    if (!silent[i] && start !== undefined) {
      runs.push({ start, end: i })
      start = undefined
    }
  }
  return runs
}

/**
 * The breaks (indices into `candidates`, in order) whose clips best fit `expected` lengths,
 * and the cost of that choice, by dynamic programming over (cut number, candidate).
 */
function bestBreaks(
  candidates: readonly Silence[],
  expected: readonly number[],
  first: number,
  last: number,
): { breaks: number[]; cost: (breaks: readonly number[]) => number } {
  const middle = (silence: Silence) => (silence.start + silence.end) / 2
  const fit = (length: number, k: number) => (Math.log(length / (expected[k] ?? 1)) / LENGTH_SPREAD) ** 2
  const gain = (silence: Silence) =>
    BREAK_WEIGHT * Math.log((silence.end - silence.start) / (MIN_BREAK_SECONDS / FRAME_SECONDS))
  const cost = (breaks: readonly number[]) => {
    const cuts = breaks.map((j) => candidates[j] as Silence)
    const edges = [first, ...cuts.map(middle), last]
    return (
      expected.reduce((total, _, k) => total + fit((edges[k + 1] ?? last) - (edges[k] ?? first), k), 0) -
      cuts.reduce((total, silence) => total + gain(silence), 0)
    )
  }

  const cuts = expected.length - 1
  // best[k][j]: lowest cost of the first k + 1 clips with cut k at candidate j.
  const best: number[][] = []
  const from: number[][] = []
  for (let k = 0; k < cuts; k += 1) {
    best.push([])
    from.push([])
    for (const [j, silence] of candidates.entries()) {
      let lowest = Infinity
      let previous = -1
      if (k === 0) lowest = fit(middle(silence) - first, 0)
      else {
        for (let p = 0; p < j; p += 1) {
          const value =
            (best[k - 1]?.[p] ?? Infinity) + fit(middle(silence) - middle(candidates[p] as Silence), k)
          if (value < lowest) {
            lowest = value
            previous = p
          }
        }
      }
      if (k === cuts - 1) lowest += fit(last - middle(silence), cuts)
      ;(best[k] as number[])[j] = lowest - gain(silence)
      ;(from[k] as number[])[j] = previous
    }
  }
  const finals = best[cuts - 1] ?? []
  let j = finals.indexOf(Math.min(...finals))
  const breaks: number[] = []
  for (let k = cuts - 1; k >= 0 && j >= 0; k -= 1) {
    breaks.unshift(j)
    j = from[k]?.[j] ?? -1
  }
  return { breaks, cost }
}

export interface SplitOptions {
  /**
   * Keep the best-fitting cuts even when they are not clear-cut, or a clip's length strays from
   * its text: for callers that check every clip's words (./wordCheck.ts), which catches a wrong
   * cut more cheaply than speaking the whole group again. Too few breaks still throws.
   */
  trustBestFit?: boolean
}

/** Splits `samples` into one clip per text, in order; throws SplitError when unsure. */
export function splitAtPauses(
  samples: Float32Array,
  sampleRate: number,
  texts: readonly string[],
  { trustBestFit = false }: SplitOptions = {},
): Float32Array[] {
  if (texts.length === 1) return [samples]
  const frame = Math.max(1, Math.round(sampleRate * FRAME_SECONDS))
  const level = speechLevel(samples, sampleRate)
  if (!Number.isFinite(level)) throw new SplitError('The recording is silent')
  const threshold = 10 ** ((level - SILENCE_BELOW_SPEECH_DB) / 10)
  const silent = framePowers(samples, sampleRate, FRAME_SECONDS).map((power) => power < threshold)
  const candidates = innerSilences(silent).filter(
    (silence) => silence.end - silence.start >= MIN_BREAK_SECONDS / FRAME_SECONDS,
  )
  if (candidates.length < texts.length - 1) {
    throw new SplitError(`Found ${candidates.length} clear breaks for ${texts.length} bubbles`)
  }

  const first = silent.indexOf(false)
  const last = silent.lastIndexOf(false) + 1
  const characters = texts.reduce((total, text) => total + text.length, 0)
  const expected = texts.map((text) => ((last - first) * text.length) / characters)
  const { breaks, cost } = bestBreaks(candidates, expected, first, last)
  const chosen = cost(breaks)
  for (const [k, j] of trustBestFit ? [] : breaks.entries()) {
    const low = breaks[k - 1] ?? -1
    const high = breaks[k + 1] ?? candidates.length
    for (let other = low + 1; other < high; other += 1) {
      if (other === j) continue
      const moved = breaks.with(k, other)
      if (cost(moved) - chosen < MIN_MARGIN) {
        throw new SplitError(`The break after bubble ${k + 1} is not clear-cut`)
      }
    }
  }

  const padding = Math.round(sampleRate * PADDING_SECONDS)
  const ordered = breaks.map((j) => candidates[j] as Silence)
  const bounds = [
    first * frame,
    ...ordered.flatMap((silence) => [silence.start * frame, silence.end * frame]),
    Math.min(samples.length, last * frame),
  ]
  const clips = texts.map((_, i) => {
    const start = bounds[2 * i] ?? 0
    const end = bounds[2 * i + 1] ?? samples.length
    return {
      start,
      end,
      clip: samples.slice(Math.max(0, start - padding), Math.min(samples.length, end + padding)),
    }
  })

  const speaking = clips.reduce((total, { start, end }) => total + end - start, 0)
  const pace = speaking / characters
  for (const [i, { start, end }] of trustBestFit ? [] : clips.entries()) {
    const ratio = (end - start) / (texts[i]?.length ?? 1) / pace
    if (ratio < PACE_RANGE[0] || ratio > PACE_RANGE[1]) {
      throw new SplitError(`Bubble ${i + 1} is ${ratio.toFixed(2)}× the expected length for its text`)
    }
  }
  return clips.map(({ clip }) => clip)
}

/** The bubbles as one text for a single request, with a long pause between them. */
export const joinWithPauses = (texts: readonly string[]): string => texts.join(' <long pause> ')
