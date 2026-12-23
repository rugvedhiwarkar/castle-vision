import type { TestResult } from '@/features/endgames/drills/tests'
import { chapterTestPath } from '@/features/endgames/paths'
import type { Course, CourseChapter } from './course'
import { lessonPath } from './paths'
import { progressOf, type MemoryBook } from './progress'
import type { CompiledChapter } from './repertoire'

/** `planned` chapters are listed before they are written. */
export type ChapterStatus = 'done' | 'started' | 'new' | 'planned'

export interface OutlineChapter {
  chapter: CourseChapter
  status: ChapterStatus
}

export interface OutlinePart {
  title: string
  chapters: readonly OutlineChapter[]
  done: number
}

/** A course as its list shows it: chapters on their own, and parts that fold. */
export interface Outline {
  items: readonly (OutlineChapter | OutlinePart)[]
  chapters: readonly OutlineChapter[]
  done: number
}

export interface CourseRecord {
  memory: MemoryBook
  /** Test results by chapter id. */
  tests: Readonly<Record<string, TestResult | undefined>>
  /** Whether a chapter with nothing to answer, such as a demo, was played to its end. */
  watched: (chapterId: string) => boolean
}

export const isPart = (item: OutlineChapter | OutlinePart): item is OutlinePart => 'chapters' in item

function statusOf(
  chapter: CourseChapter,
  compiled: CompiledChapter | undefined,
  { memory, tests, watched }: CourseRecord,
): ChapterStatus {
  if (chapter.test) return tests[chapter.id] ? 'done' : 'new'
  if (!compiled) return 'planned'
  if (compiled.cards.length === 0) return watched(chapter.id) ? 'done' : 'new'
  const { learnt, total } = progressOf(compiled.cards, memory, 0)
  return learnt === total ? 'done' : learnt > 0 ? 'started' : 'new'
}

const countDone = (chapters: readonly OutlineChapter[]) =>
  chapters.filter((entry) => entry.status === 'done').length

export function courseOutline(
  course: Pick<Course, 'chapters' | 'parts'>,
  compiled: readonly CompiledChapter[],
  record: CourseRecord,
): Outline {
  const compiledById = new Map(compiled.map((entry) => [entry.chapter.id, entry]))
  const chapters = course.chapters.map((chapter) => ({
    chapter,
    status: statusOf(chapter, compiledById.get(chapter.id), record),
  }))
  const parts = course.parts ?? []
  const items = chapters.flatMap((entry): (OutlineChapter | OutlinePart)[] => {
    const part = parts.find(({ chapters: ids }) => ids.includes(entry.chapter.id))
    if (!part) return [entry]
    // The whole part stands where its first chapter does.
    if (part.chapters[0] !== entry.chapter.id) return []
    const own = chapters.filter(({ chapter }) => part.chapters.includes(chapter.id))
    return [{ title: part.title, chapters: own, done: countDone(own) }]
  })
  return { items, chapters, done: countDone(chapters) }
}

/** The chapter to go on with: the first unfinished one, or the first of a finished course. */
export const chapterToContinue = ({ chapters }: Outline): OutlineChapter | undefined =>
  chapters.find(({ status }) => status === 'new' || status === 'started') ?? chapters[0]

/** Where a chapter is played: its test, or its lesson, replayed once there is nothing left to learn. */
export const chapterPath = (courseId: string, { chapter, status }: OutlineChapter): string =>
  chapter.test
    ? chapterTestPath(courseId, chapter.id)
    : lessonPath(courseId, chapter.id, chapter.demo || status === 'done' ? 'replay' : 'continue')
