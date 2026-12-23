export type LessonMode = 'continue' | 'replay'

/** Every course lives under /courses; opening courses lived under /openings, which redirects. */
export const coursePath = (courseId: string): string => `/courses/${courseId}`

/** The course page with a chapter chosen. */
export const courseChapterPath = (courseId: string, chapterId: string): string =>
  `${coursePath(courseId)}?chapter=${chapterId}`

/** "continue" picks up at the first line with moves still to learn; "replay" teaches every line. */
export const lessonPath = (courseId: string, chapterId: string, mode: LessonMode = 'continue'): string =>
  `/courses/${courseId}/learn/${chapterId}${mode === 'replay' ? '?mode=replay' : ''}`

export const REVIEW_PATH = '/openings/review'

/** A course's due moves, or with `practice` a random set of learnt ones off the schedule. */
export const drillPath = (courseId: string, practice = false): string =>
  `/courses/${courseId}/drill${practice ? '?mode=practice' : ''}`
