import type { Course } from '@/features/openings/course'
import type { CompiledChapter } from '@/features/openings/repertoire'
import { sideToMove } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { endingById, type Ending } from './catalogue'

/** The endings of the Endgames page, grouped like the course that teaches them, easiest first. */

export interface EndingGroup {
  title: string
  endings: readonly Ending[]
}

const PARTS: readonly { title: string; ids: readonly string[] }[] = [
  { title: 'The mates', ids: ['ladder', 'queen-mate', 'rook-mate', 'stalemate-traps'] },
  {
    title: 'King and pawn',
    ids: ['square', 'opposition', 'key-squares', 'pawn-promotion', 'rook-pawn', 'more-pawns', 'queen-v-pawn'],
  },
  { title: 'Rook endings', ids: ['rook-v-pawn', 'philidor', 'lucena', 'rook-behind'] },
]

export const ENDING_GROUPS: readonly EndingGroup[] = PARTS.map(({ title, ids }) => ({
  title,
  endings: ids.flatMap((id) => endingById(id) ?? []),
}))

/** The ending to go on with: the first one not yet solved, or the first of all. */
export function endingToContinue(solved: (endingId: string) => boolean): Ending | undefined {
  const endings = ENDING_GROUPS.flatMap((group) => group.endings)
  return endings.find(({ id }) => !solved(id)) ?? endings[0]
}

/** The side the player has in `ending`: the one to move at its start. */
export const endingSide = ({ source }: Ending): Color =>
  source.kind === 'random' ? (source.toMove ?? 'white') : sideToMove(source.fens[0] ?? '')

/** King and pawn has no lesson of its own: the king in front of its pawn, about to win. */
const EXAMPLES: Readonly<Record<string, string>> = {
  'pawn-promotion': '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1',
}

const pieceLetters = (letters: string): string => [...letters.replace(/[^a-z]|k/gi, '')].toSorted().join('')

/** A position that shows `ending` on the board: its own fixed one, or the first of its lesson with those pieces. */
export function endingExample(
  { id, source }: Ending,
  course: Pick<Course, 'chapters'>,
  compiled: readonly CompiledChapter[],
): string | undefined {
  if (source.kind === 'fixed') return source.fens[0]
  const wanted = pieceLetters(source.pieces + (source.blackPieces ?? '').toLowerCase())
  const chapter = course.chapters.find(({ practice }) => practice === id)
  const lesson = compiled.find((entry) => entry.chapter.id === chapter?.id)
  return (
    lesson?.lines
      .flatMap((line) => line.moves[0]?.fenBefore ?? [])
      .find((fen) => pieceLetters(fen.split(' ')[0] ?? '') === wanted) ?? EXAMPLES[id]
  )
}
