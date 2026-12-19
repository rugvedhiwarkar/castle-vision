/**
 * Which coach lines `npm run data:voice` records and lists, kept free of files and network
 * so it can be tested.
 *
 * The manifest always lists every current line that has a recording, whichever chapters a
 * run records: recording one chapter never drops the others. Only files no current line
 * uses are removed.
 */

export interface ChapterLines {
  course: string
  chapter: string
  lines: readonly string[]
}

export const chapterKey = ({ course, chapter }: Pick<ChapterLines, 'course' | 'chapter'>) =>
  `${course}/${chapter}`

/**
 * The chapters named on the command line: `vienna` takes a whole course, `vienna/gambit-ng8`
 * one chapter, and no names take everything. A name that matches nothing is an error, so a
 * typo never quietly records nothing.
 */
export function selectChapters(chapters: readonly ChapterLines[], names: readonly string[]): ChapterLines[] {
  if (names.length === 0) return [...chapters]
  const unknown = names.filter((name) => !chapters.some((entry) => matches(entry, name)))
  if (unknown.length > 0) {
    const known = chapters.map(chapterKey).join(', ') || 'none'
    throw new Error(`No chapter matches ${unknown.join(', ')}. Chapters with lines: ${known}`)
  }
  return chapters.filter((entry) => names.some((name) => matches(entry, name)))
}

const matches = (entry: ChapterLines, name: string) => name === entry.course || name === chapterKey(entry)

/** Each distinct line once, in the order the chapters show them. */
export const distinctLines = (chapters: readonly ChapterLines[]): string[] => [
  ...new Set(chapters.flatMap((entry) => entry.lines)),
]

export interface VoicePlan {
  /** Lines of the chosen chapters that have no recording yet. */
  toRecord: string[]
  /** Every current line's recording file, by its text. */
  files: ReadonlyMap<string, string>
}

export function planRecordings(
  all: readonly ChapterLines[],
  selected: readonly ChapterLines[],
  fileOf: (text: string) => string,
  isRecorded: (text: string) => boolean,
): VoicePlan {
  const files = new Map(distinctLines(all).map((text) => [text, fileOf(text)]))
  return { toRecord: distinctLines(selected).filter((text) => !isRecorded(text)), files }
}

/** The manifest's lines: every current line that has a recording. */
export const manifestLines = (
  files: ReadonlyMap<string, string>,
  isRecorded: (text: string) => boolean,
): Record<string, string> => Object.fromEntries([...files].filter(([text]) => isRecorded(text)))

/** Files in the output folder that no current line uses. */
export function staleFiles(
  present: readonly string[],
  files: ReadonlyMap<string, string>,
  keep: readonly string[],
): string[] {
  const wanted = new Set([...files.values(), ...keep])
  return present.filter((file) => !wanted.has(file))
}
