/**
 * Which Syzygy table files the app serves. The course plays out a dozen endings, but probing
 * a position also reads the tables its captures and promotions lead to, so the served set is
 * the course's endings closed under captures and promotions. Underpromotions are followed
 * into endings of up to four pieces and, from the course's own endings, into pawnless ones
 * (rook, bishop or knight from a Lucena, about 12 MiB); the five-piece endings with pawns left would add some 250 MiB for
 * moves nobody plays, so the reader skips those where a queen promotion already wins and
 * otherwise leaves that position to Lichess.
 */
import { tableName } from '../../src/lib/chess/syzygy/material.ts'

/** The endings Endgame Fundamentals plays out (docs/plans/endgame-course.md). */
export const COURSE_ENDINGS = [
  'KQvK',
  'KRvK',
  'KPvK',
  'KRRvK',
  'KQRvK',
  'KPPvK',
  'KPvKP',
  'KPPvKP',
  'KQvKP',
  'KRvKP',
  'KRvKR',
  'KRPvKR',
] as const

/** Largest ending reached by an underpromotion that is still served. */
const UNDERPROMOTION_PIECES = 4

/**
 * The material balances reachable from `side` against `other` in one move of `side`. `direct`
 * marks a course ending itself, whose pawnless underpromotions are served too.
 */
function successors(side: string, other: string, direct: boolean): string[] {
  const next: string[] = []
  // A capture removes one of the other side's pieces (never the king, which comes first).
  for (let i = 1; i < other.length; i++) next.push(`${side}v${other.slice(0, i)}${other.slice(i + 1)}`)
  for (let i = 0; i < side.length; i++) {
    if (side.charAt(i) !== 'P') continue
    for (const piece of ['Q', 'R', 'B', 'N']) {
      const promoted = `${side.slice(0, i)}${piece}${side.slice(i + 1)}`
      const small = side.length + other.length <= UNDERPROMOTION_PIECES
      const pawnless = direct && !promoted.includes('P') && !other.includes('P')
      if (piece === 'Q' || small || pawnless) next.push(`${promoted}v${other}`)
    }
  }
  return next
}

/** `endings` and every table reached from them by captures and promotions, sorted. */
export function materialClosure(endings: readonly string[]): string[] {
  const direct = new Set(endings.map(tableName))
  const seen = new Set<string>()
  const pending = [...direct]
  for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
    if (seen.has(name) || name === 'KvK') continue
    seen.add(name)
    const [white = '', black = ''] = name.split('v')
    const first = direct.has(name)
    pending.push(...[...successors(white, black, first), ...successors(black, white, first)].map(tableName))
  }
  return [...seen].toSorted()
}
