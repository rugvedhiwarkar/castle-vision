import type { LoaderFunctionArgs } from 'react-router'
import { findCourse } from '../courses'
import { repertoireFor } from '../repertoire'
import { readDraft } from '../tree/draftTree'

const notFound = (): never => {
  throw new Response('Not Found', { status: 404 })
}

/** Unknown course ids are a 404, handled by the route's error element. */
export function courseLoader({ params }: LoaderFunctionArgs): null {
  if (!findCourse(params['courseId'] ?? '')) notFound()
  return null
}

/** A course's draft tree, read and joined with its provenance log. */
export async function draftLoader({ params }: LoaderFunctionArgs) {
  const course = findCourse(params['courseId'] ?? '') ?? notFound()
  const entry = course.drafts?.find((draft) => draft.id === params['draftId']) ?? notFound()
  const { pgn, provenance } = await entry.load()
  return { course, title: entry.title, draft: readDraft(pgn, provenance, course.side) }
}

/** Lessons exist only for chapters that have been written. */
export function lessonLoader({ params }: LoaderFunctionArgs): null {
  const course = findCourse(params['courseId'] ?? '') ?? notFound()
  const written = repertoireFor(course).chapters.some(({ chapter }) => chapter.id === params['chapterId'])
  if (!written) notFound()
  return null
}
