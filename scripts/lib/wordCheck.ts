/**
 * Checking that a recording says what its text says, word for word, from a transcript of it.
 * Bubbles spoken together are cut apart at the pauses (./pauses.ts); a cut in the wrong place,
 * or a sentence the voice skipped, shows up here as missing or extra words.
 *
 * Words are compared after normalising what a transcript may write differently: case,
 * punctuation, digits ("e5", "E-5" and "e five" are the same), and common contractions.
 */

const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'] as const

const CONTRACTIONS: Readonly<Record<string, string>> = {
  "it's": 'it is',
  "that's": 'that is',
  "there's": 'there is',
  "here's": 'here is',
  "what's": 'what is',
  "let's": 'let us',
  "i'm": 'i am',
  "i'll": 'i will',
  "i'd": 'i would',
  "i've": 'i have',
  "you're": 'you are',
  "you'll": 'you will',
  "you'd": 'you would',
  "you've": 'you have',
  "we'll": 'we will',
  "we're": 'we are',
  "they're": 'they are',
  "don't": 'do not',
  "doesn't": 'does not',
  "didn't": 'did not',
  "can't": 'cannot',
  "won't": 'will not',
  "isn't": 'is not',
  "aren't": 'are not',
  "wasn't": 'was not',
  "couldn't": 'could not',
  "wouldn't": 'would not',
  "shouldn't": 'should not',
  // A transcript may spell the American way; the scripts are British.
  center: 'centre',
  centers: 'centres',
  color: 'colour',
  colors: 'colours',
  favorite: 'favourite',
}

/** The words of `text` in a form a transcript and its script can be compared in. */
export function normaliseWords(text: string): string[] {
  const lowered = text
    .toLowerCase()
    .replaceAll(/[’‘]/g, "'")
    .replaceAll(/\b([a-h])-?([1-8])\b/g, '$1 $2')
    .replaceAll(/(\d)/g, ' $1 ')
  return lowered
    .split(/[^a-z0-9']+/)
    .flatMap((word) => (CONTRACTIONS[word] ?? word).split(' '))
    .map((word) => word.replaceAll("'", ''))
    .map((word) => (/^\d$/.test(word) ? DIGITS[Number(word)] : word))
    .filter((word): word is string => Boolean(word))
}

export interface WordCheck {
  ok: boolean
  /** Word edits (missed, added or changed words) per word of the script. */
  errorRate: number
  /** The longest run of consecutive script words the recording left out. */
  longestGap: number
  /**
   * Words heard before the script's first word or after its last: a neighbouring bubble's
   * words, left in a clip by a cut in the wrong place.
   */
  edgeExtras: number
}

/** Edits per script word above which a recording is not trusted. */
export const MAX_ERROR_RATE = 0.15
/** A run of this many missing words is a skipped phrase, whatever the error rate. */
export const MAX_GAP = 3
/** Extra words at either end of a clip it accepts: none, since each would be heard. */
export const MAX_EDGE_EXTRAS = 0

/** Compares a transcript (`heard`) with the text the recording should say. */
export function checkWords(script: string, heard: string): WordCheck {
  const expected = normaliseWords(script)
  const actual = normaliseWords(heard)
  if (expected.length === 0)
    return { ok: actual.length === 0, errorRate: actual.length, longestGap: 0, edgeExtras: actual.length }

  // Edit distance over words, remembering which script words were dropped.
  const rows = expected.length + 1
  const cols = actual.length + 1
  const cost: number[] = Array.from({ length: rows * cols }, () => 0)
  const at = (i: number, j: number) => cost[i * cols + j] ?? 0
  for (let i = 0; i < rows; i += 1) cost[i * cols] = i
  for (let j = 0; j < cols; j += 1) cost[j] = j
  for (let i = 1; i < rows; i += 1)
    for (let j = 1; j < cols; j += 1)
      cost[i * cols + j] = Math.min(
        at(i - 1, j) + 1,
        at(i, j - 1) + 1,
        at(i - 1, j - 1) + (expected[i - 1] === actual[j - 1] ? 0 : 1),
      )

  let longestGap = 0
  let gap = 0
  let edgeExtras = 0
  for (let i = rows - 1, j = cols - 1; i > 0 || j > 0;) {
    if (i > 0 && j > 0 && at(i, j) === at(i - 1, j - 1) + (expected[i - 1] === actual[j - 1] ? 0 : 1)) {
      gap = 0
      i -= 1
      j -= 1
    } else if (i > 0 && at(i, j) === at(i - 1, j) + 1) {
      gap += 1
      longestGap = Math.max(longestGap, gap)
      i -= 1
    } else {
      // A heard word matched to no script word, before the first or after the last of them.
      if (i === 0 || i === rows - 1) edgeExtras += 1
      gap = 0
      j -= 1
    }
  }

  const errorRate = at(rows - 1, cols - 1) / expected.length
  return {
    ok: errorRate <= MAX_ERROR_RATE && longestGap < MAX_GAP && edgeExtras <= MAX_EDGE_EXTRAS,
    errorRate,
    longestGap,
    edgeExtras,
  }
}
