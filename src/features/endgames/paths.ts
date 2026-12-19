export const ENDGAMES_PATH = '/endgames'

/** Due concept cards, each reviewed with a fresh drill position. */
export const ENDGAME_REVIEW_PATH = `${ENDGAMES_PATH}/review`

export const endingPath = (endingId: string): string => `${ENDGAMES_PATH}/${endingId}`

export const drillsPath = (endingId: string): string => `${endingPath(endingId)}/drills`

/** A course's test chapter: drill positions mixed from the endings it covers. */
export const chapterTestPath = (courseId: string, chapterId: string): string =>
  `/courses/${courseId}/test/${chapterId}`
