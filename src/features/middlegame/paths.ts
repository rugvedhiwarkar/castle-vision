/** A chapter's practice: its exercises or its puzzles. */
export const chapterPracticePath = (courseId: string, chapterId: string): string =>
  `/courses/${courseId}/practice/${chapterId}`

/** The course's due motif cards, each reviewed with a fresh position. */
export const motifReviewPath = (courseId: string): string => `/courses/${courseId}/motif-review`

export const POSITION_PLAYOUT_PATH = '/position-playout'

export interface PositionPlayout {
  fen: string
  /** The player's moves before the game stops. */
  moves: number
  /** The chapter it belongs to: its title, goal and review card. */
  courseId?: string
  chapterId?: string
}

/** A game against Maia from a given position, to a set number of moves. */
export function positionPlayoutPath({ fen, moves, courseId, chapterId }: PositionPlayout): string {
  const query = new URLSearchParams({ fen, moves: String(moves) })
  if (courseId && chapterId) {
    query.set('course', courseId)
    query.set('chapter', chapterId)
  }
  return `${POSITION_PLAYOUT_PATH}?${query.toString()}`
}
