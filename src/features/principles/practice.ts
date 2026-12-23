import { chapterSide, type Course } from '@/features/openings/course'
import type { LineMove, CompiledChapter } from '@/features/openings/repertoire'
import type { Color } from '@/lib/chess/square'
import { follows, principleById, type Principle, type PrincipleCourse, type PrincipleId } from './catalogue'
import { moveFacts } from './rules'

/** The rules of the Opening Practice page, grouped as the courses that teach them group their chapters. */

export interface PractisedRule {
  principle: Principle
  courseId: string
  chapterId: string
  /** The side the rule is practised from. */
  side: Color
}

export interface PracticePart {
  title: string
  rules: readonly PractisedRule[]
}

export interface PracticeList {
  id: PrincipleCourse
  /** The rating the course starts at. */
  from: number
  parts: readonly PracticePart[]
}

type Taught = Pick<Course, 'id' | 'side' | 'level' | 'chapters' | 'parts'>

/** The rules the written chapters teach, in course order, each once: only those can be practised. */
export function practiceLists(courses: readonly Taught[]): PracticeList[] {
  const seen = new Set<PrincipleId>()
  return courses.flatMap((course) => {
    const rules = course.chapters.flatMap((chapter) =>
      (chapter.pgn ? (chapter.principles?.rules ?? []) : []).flatMap((id): PractisedRule[] => {
        if (seen.has(id)) return []
        seen.add(id)
        return [
          {
            principle: principleById(id),
            courseId: course.id,
            chapterId: chapter.id,
            side: chapterSide(course, chapter),
          },
        ]
      }),
    )
    const [first] = rules
    if (!first) return []
    const parts = (course.parts ?? []).map(({ title, chapters }) => ({
      title,
      rules: rules.filter(({ chapterId }) => chapters.includes(chapterId)),
    }))
    return [
      {
        id: first.principle.course,
        from: course.level.min,
        parts: parts.filter((part) => part.rules.length > 0),
      },
    ]
  })
}

export const rulesOf = (list: PracticeList): PractisedRule[] => list.parts.flatMap((part) => part.rules)

/** The list to open on: the hardest one a player at `rating` has reached, the first while it is unknown. */
export const listForRating = (
  lists: readonly PracticeList[],
  rating: number | null,
): PracticeList | undefined =>
  (rating === null ? undefined : lists.findLast(({ from }) => from <= rating)) ?? lists[0]

/** The rule to go on with: the first one not yet played out, or the first of a finished list. */
export function ruleToContinue(
  list: PracticeList,
  solved: (rule: PrincipleId) => boolean,
): PractisedRule | undefined {
  const rules = rulesOf(list)
  return rules.find(({ principle }) => !solved(principle.id)) ?? rules[0]
}

/**
 * The move of the rule's lesson that shows it on the board: the first one of `side` that follows the
 * rule by what it does, or the end of the lesson's first line for a rule about the whole position.
 */
export function ruleExample(
  chapter: Pick<CompiledChapter, 'lines'>,
  { principle, side }: Pick<PractisedRule, 'principle' | 'side'>,
): LineMove | undefined {
  const visible = principle.follows.every((group) => group.length > 0)
  const shown = visible
    ? chapter.lines
        .flatMap((line) => line.moves)
        .find((move) => {
          const facts = moveFacts(move.fenBefore, move.fenAfter, move.uci)
          return facts.color === side && follows(principle, facts.tags)
        })
    : undefined
  return shown ?? chapter.lines[0]?.moves.at(-1)
}
