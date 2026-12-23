/**
 * Captions for the short clips: a scene's narration cut into phrases of a few words, each timed
 * across the narration clip. Most short clips are watched with the sound off, so the words are
 * drawn over the page while it is filmed.
 *
 * Gemini gives no word timings, so the timing is estimated from the text: each sentence gets a
 * share of the speech in proportion to its length, and each boundary between sentences snaps to
 * the nearest pause found in the clip, where the voice actually stops.
 */

export interface Caption {
  /** Seconds from the start of the narration clip. */
  start: number
  end: number
  text: string
}

/** A pause in the clip, in seconds from its start. */
export interface Silence {
  start: number
  end: number
}

/** The longest phrase on screen at once, in characters and in words. */
const MAX_CHARACTERS = 24
const MAX_WORDS = 5
/** How far a sentence boundary may move to meet a pause, in seconds. */
const SNAP_SECONDS = 0.9

/** The narration's sentences, each with its closing punctuation; a full stop inside a word (an address) is not an end. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.?!]["”’]?)\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

/**
 * A sentence cut into phrases short enough to read at a glance: at commas where it can be, and
 * otherwise before the word that would make a phrase too long.
 */
export function phrases(sentence: string): string[] {
  const out: string[] = []
  let current: string[] = []
  const flush = () => {
    if (current.length > 0) out.push(current.join(' '))
    current = []
  }
  for (const word of sentence.split(/\s+/).filter(Boolean)) {
    const longer = [...current, word].join(' ')
    if (current.length > 0 && (longer.length > MAX_CHARACTERS || current.length >= MAX_WORDS)) flush()
    current.push(word)
    if (/[,;:—]$/.test(word) && current.join(' ').length >= 10) flush()
  }
  flush()
  // A last word left alone reads badly; it joins the phrase before it when that stays short.
  const last = out.at(-1)
  const before = out.at(-2)
  if (last && before && !last.includes(' ') && `${before} ${last}`.length <= MAX_CHARACTERS + 6) {
    out.splice(-2, 2, `${before} ${last}`)
  }
  return out
}

/** Shares `start`..`end` among `parts` in proportion to their lengths. */
function spread(parts: readonly string[], start: number, end: number): Caption[] {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  let at = start
  return parts.map((text) => {
    const from = at
    at += ((end - start) * text.length) / total
    return { start: from, end: at, text }
  })
}

/**
 * Times the narration's phrases across a clip of `seconds`, given the pauses found in it. Leading
 * and trailing silence is left uncaptioned.
 */
export function timeCaptions(
  narration: string,
  seconds: number,
  silences: readonly Silence[] = [],
): Caption[] {
  const parts = sentences(narration)
  if (parts.length === 0 || seconds <= 0) return []
  const lead = silences.find((silence) => silence.start <= 0.05)
  const tail = silences.find((silence) => silence.end >= seconds - 0.05)
  const speechStart = lead?.end ?? 0
  const speechEnd = Math.max(speechStart + 0.1, tail?.start ?? seconds)
  const inner = silences.filter((silence) => silence !== lead && silence !== tail)

  // Estimated sentence boundaries, each moved to the middle of the nearest pause if one is close.
  const estimated = spread(parts, speechStart, speechEnd)
  const used = new Set<Silence>()
  const bounds = [speechStart]
  for (const sentence of estimated.slice(0, -1)) {
    const near = inner
      .filter((silence) => !used.has(silence))
      .map((silence) => ({ silence, distance: Math.abs((silence.start + silence.end) / 2 - sentence.end) }))
      .filter(({ distance }) => distance <= SNAP_SECONDS)
      .toSorted((a, b) => a.distance - b.distance)[0]
    const previous = bounds.at(-1) ?? speechStart
    if (near && near.silence.start > previous) {
      used.add(near.silence)
      bounds.push((near.silence.start + near.silence.end) / 2)
    } else bounds.push(Math.max(previous + 0.2, sentence.end))
  }
  bounds.push(speechEnd)

  return parts.flatMap((sentence, index) =>
    spread(phrases(sentence), bounds[index] ?? speechStart, bounds[index + 1] ?? speechEnd),
  )
}

/** The pauses ffmpeg's silencedetect filter reports in its log. */
export function parseSilences(log: string, seconds: number): Silence[] {
  const out: Silence[] = []
  let start: number | undefined
  for (const line of log.split('\n')) {
    const begins = /silence_start: (-?[\d.]+)/.exec(line)
    const ends = /silence_end: ([\d.]+)/.exec(line)
    if (begins) start = Math.max(0, Number(begins[1]))
    if (ends && start !== undefined) {
      out.push({ start, end: Number(ends[1]) })
      start = undefined
    }
  }
  if (start !== undefined) out.push({ start, end: seconds })
  return out
}
