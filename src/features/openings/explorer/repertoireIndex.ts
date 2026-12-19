import { positionKey } from '@/lib/chess/position'
import { toUci } from '@/lib/chess/uci'
import type { Course } from '../course'
import { repertoireFor } from '../repertoire'

/**
 * Where the courses meet the explorer: for a position, which moves a course plays
 * ("yours") and which opponent replies it has prepared.
 */

export interface RepertoireMark {
  courseId: string
  courseTitle: string
  kind: 'yours' | 'prepared'
}

/** Position key → UCI move → the courses that contain it. */
export type RepertoireIndex = ReadonlyMap<string, ReadonlyMap<string, readonly RepertoireMark[]>>

export function buildRepertoireIndex(courses: readonly Course[]): RepertoireIndex {
  const index = new Map<string, Map<string, RepertoireMark[]>>()
  for (const course of courses) {
    for (const { lines } of repertoireFor(course).chapters) {
      for (const line of lines) {
        for (const move of line.moves) {
          const key = positionKey(move.fenBefore)
          const uci = toUci(move.uci)
          const byMove = index.get(key) ?? new Map<string, RepertoireMark[]>()
          index.set(key, byMove)
          const marks = byMove.get(uci) ?? []
          byMove.set(uci, marks)
          if (!marks.some((mark) => mark.courseId === course.id)) {
            marks.push({
              courseId: course.id,
              courseTitle: course.title,
              kind: move.byPlayer ? 'yours' : 'prepared',
            })
          }
        }
      }
    }
  }
  return index
}

const EMPTY: ReadonlyMap<string, readonly RepertoireMark[]> = new Map()

export const marksAt = (
  index: RepertoireIndex,
  fen: string,
): ReadonlyMap<string, readonly RepertoireMark[]> => index.get(positionKey(fen)) ?? EMPTY
