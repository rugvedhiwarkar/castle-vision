/** A First Moves chapter's exercises. */
export const basicsPracticePath = (courseId: string, chapterId: string): string =>
  `/courses/${courseId}/basics/${chapterId}`

/** The course's due rule cards, each with a fresh exercise. */
export const basicsReviewPath = (courseId: string): string => `/courses/${courseId}/basics-review`
