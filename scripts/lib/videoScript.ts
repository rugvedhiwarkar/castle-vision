/**
 * Reads a video script (docs/video/<name>-script.md) into its scenes. The Markdown file is the
 * single source: the narration recorded, the scenes filmed and the cut assembled all follow it,
 * so editing a line there and running the video scripts again is the whole edit.
 *
 * A scene is a `### <n>. <title>` heading followed by a `**Viktor:**` paragraph. A line
 * `_Chapter card: <text>_` between scenes asks for a silent title card before the next scene.
 */

export interface VideoScene {
  /** The scene's number in the script, from 1. */
  number: number
  title: string
  /** Viktor's words for the scene, joined into one line. */
  narration: string
  /** A silent chapter card shown just before the scene. */
  cardBefore?: string
}

export class VideoScriptError extends Error {
  override name = 'VideoScriptError'
}

const HEADING = /^###\s+(\d+)\.\s+(.+?)(?:\s+\(about [^)]*\))?\s*$/
const NARRATION = /^\*\*Viktor:\*\*\s*(.*)$/
/** Emphasis either way: Prettier writes `_..._` where `*...*` was typed. */
const CARD = /^([*_])Chapter card:\s*(.+?)\1\s*$/

export function parseVideoScript(markdown: string): VideoScene[] {
  const scenes: VideoScene[] = []
  let current: { number: number; title: string; cardBefore?: string; words: string[] | undefined } | undefined
  let pendingCard: string | undefined
  let inNarration = false

  const finish = () => {
    if (!current) return
    if (!current.words || current.words.length === 0)
      throw new VideoScriptError(`Scene ${current.number} ("${current.title}") has no **Viktor:** line`)
    scenes.push({
      number: current.number,
      title: current.title,
      narration: current.words.join(' ').replace(/\s+/g, ' ').trim(),
      ...(current.cardBefore === undefined ? {} : { cardBefore: current.cardBefore }),
    })
  }

  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim()
    const heading = HEADING.exec(line)
    if (heading) {
      finish()
      const number = Number(heading[1])
      const expected = scenes.length + 1
      if (number !== expected) throw new VideoScriptError(`Scene ${number} should be numbered ${expected}`)
      current = {
        number,
        title: heading[2] ?? '',
        words: undefined,
        ...(pendingCard === undefined ? {} : { cardBefore: pendingCard }),
      }
      pendingCard = undefined
      inNarration = false
      continue
    }
    const card = CARD.exec(line)
    if (card) {
      pendingCard = card[2]
      inNarration = false
      continue
    }
    const narration = NARRATION.exec(line)
    if (narration && current) {
      if (current.words) throw new VideoScriptError(`Scene ${current.number} has two **Viktor:** lines`)
      current.words = [narration[1] ?? '']
      inNarration = true
      continue
    }
    if (line === '' || line.startsWith('#')) {
      inNarration = false
      continue
    }
    if (inNarration && current?.words) current.words.push(line)
  }
  finish()
  if (pendingCard !== undefined)
    throw new VideoScriptError(`Chapter card "${pendingCard}" has no scene after it`)
  if (scenes.length === 0) throw new VideoScriptError('The script has no scenes')
  return scenes
}
