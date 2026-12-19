/**
 * Speaking several bubbles in one request: the voice keeps one tone through a request, while
 * separate requests each pick their own, and one request for a group stretches the daily
 * quota as far as the group is large.
 *
 * A take that cannot be cut apart cleanly (see ./pauses.ts) is not trusted: the group is
 * halved and each half spoken again, down to single bubbles if need be. When every clip is
 * checked word for word, the best cut is kept even if it is not clear-cut, and only the clips
 * that fail the check are spoken again: a wrong cut shows up there, and two clips cost less to
 * redo than five.
 */
import type { GeminiVoice, Speech } from './gemini.ts'
import { joinWithPauses, splitAtPauses, SplitError } from './pauses.ts'

export type Speak = (text: string, voice: GeminiVoice) => Promise<Speech>

/** Whether a clip says its text (see ./wordCheck.ts); used on clips cut from a group. */
export type CheckClip = (clip: Speech, text: string) => Promise<boolean>

export interface ClipCheck {
  clip: CheckClip
  onCheckFailed?: (text: string) => void
}

/**
 * One clip per text, in order. `onSplitFailed` hears about every group that had to be halved.
 * With `check`, every clip cut from a group must say its text; those that do not (a skipped
 * phrase, a cut in the wrong place) are spoken again, together if there are several, and
 * `onCheckFailed` hears of each.
 */
export async function speakTogether(
  speak: Speak,
  texts: readonly string[],
  voice: GeminiVoice,
  onSplitFailed?: (texts: readonly string[], error: SplitError) => void,
  check?: ClipCheck,
): Promise<Speech[]> {
  if (texts.length === 1) return [await speak(texts[0] ?? '', voice)]
  const clips = await speakGroup(speak, texts, voice, onSplitFailed, check !== undefined)
  if (!check) return clips
  const failed: number[] = []
  for (const [i, clip] of clips.entries()) {
    const text = texts[i] ?? ''
    // oxlint-disable-next-line no-await-in-loop -- one request at a time keeps within the rate limits
    if (!(await check.clip(clip, text))) {
      check.onCheckFailed?.(text)
      failed.push(i)
    }
  }
  if (failed.length === 0) return clips
  const again = await speakAgain(
    speak,
    failed.map((i) => texts[i] ?? ''),
    texts.length,
    voice,
    onSplitFailed,
    check,
  )
  const result = [...clips]
  for (const [k, i] of failed.entries()) result[i] = again[k] as Speech
  return result
}

/**
 * The texts whose clips failed, spoken again: alone, or as a smaller group than the one they
 * came from, so the retries always end.
 */
async function speakAgain(
  speak: Speak,
  texts: readonly string[],
  groupSize: number,
  voice: GeminiVoice,
  onSplitFailed: ((texts: readonly string[], error: SplitError) => void) | undefined,
  check: ClipCheck,
): Promise<Speech[]> {
  if (texts.length < groupSize) return speakTogether(speak, texts, voice, onSplitFailed, check)
  const half = Math.ceil(texts.length / 2)
  const first = await speakTogether(speak, texts.slice(0, half), voice, onSplitFailed, check)
  return [...first, ...(await speakTogether(speak, texts.slice(half), voice, onSplitFailed, check))]
}

async function speakGroup(
  speak: Speak,
  texts: readonly string[],
  voice: GeminiVoice,
  onSplitFailed: ((texts: readonly string[], error: SplitError) => void) | undefined,
  trustBestFit: boolean,
): Promise<Speech[]> {
  const take = await speak(joinWithPauses(texts), voice)
  try {
    return splitAtPauses(take.samples, take.sampleRate, texts, { trustBestFit }).map((samples) => ({
      samples,
      sampleRate: take.sampleRate,
    }))
  } catch (error) {
    if (!(error instanceof SplitError)) throw error
    onSplitFailed?.(texts, error)
    const half = Math.ceil(texts.length / 2)
    // Halves are checked by the caller with the rest, so they are spoken unchecked here.
    const first = await speakUnchecked(speak, texts.slice(0, half), voice, onSplitFailed, trustBestFit)
    return [...first, ...(await speakUnchecked(speak, texts.slice(half), voice, onSplitFailed, trustBestFit))]
  }
}

/** A single text is spoken as is; a group is spoken and split, its clips checked by the caller. */
const speakUnchecked = (
  speak: Speak,
  texts: readonly string[],
  voice: GeminiVoice,
  onSplitFailed: ((texts: readonly string[], error: SplitError) => void) | undefined,
  trustBestFit: boolean,
): Promise<Speech[]> =>
  texts.length === 1
    ? speak(texts[0] ?? '', voice).then((speech) => [speech])
    : speakGroup(speak, texts, voice, onSplitFailed, trustBestFit)

/**
 * Consecutive groups of at most `size` texts and `maxCharacters` characters (a longer text
 * gets a group of its own), so each request stays short enough to speak in one breath.
 */
export function groupTexts(texts: readonly string[], size: number, maxCharacters: number): string[][] {
  const groups: string[][] = []
  let current: string[] = []
  let characters = 0
  for (const text of texts) {
    if (current.length > 0 && (current.length >= size || characters + text.length > maxCharacters)) {
      groups.push(current)
      current = []
      characters = 0
    }
    current.push(text)
    characters += text.length
  }
  if (current.length > 0) groups.push(current)
  return groups
}
