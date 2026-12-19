/**
 * What the voice scripts share: the app's own lesson lines, speech text and coach voice
 * (loaded through Vite, so the scripts never disagree with the app), the Gemini key, and
 * file helpers.
 */
import { readFile, rename, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { envValue } from './env.ts'
import type { GeminiVoice } from './gemini.ts'
import type { ChapterLines } from './voiceLines.ts'

/** The parts of the app's modules the voice scripts rely on. */
export interface AppModules {
  chapters: ChapterLines[]
  speakable: (text: string) => string
  voice: GeminiVoice
}

interface CompiledCourse {
  chapters: readonly { chapter: { id: string } }[]
}

/** The lines outside any course, recorded as one more "course" (`npm run data:voice -- app`). */
export const APP_LINES = 'app'

export async function loadApp(): Promise<AppModules> {
  const server = await createServer({
    // No file watcher: it would crawl .cache and other sessions' worktrees (tens of thousands
    // of files), which stalls module loads past Vite's 60-second timeout.
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  })
  try {
    const load = (path: string) => server.ssrLoadModule(path) as Promise<Record<string, never>>
    const [courses, repertoire, lesson, speech, coach, welcome] = await Promise.all([
      load('/src/features/openings/courses/index.ts'),
      load('/src/features/openings/repertoire.ts'),
      load('/src/features/openings/lesson.ts'),
      load('/src/features/openings/speech.ts'),
      load('/src/features/coach/persona.ts'),
      load('/src/features/onboarding/script.ts'),
    ])
    const compile = repertoire['compileCourse'] as (course: unknown) => CompiledCourse
    const buildLesson = lesson['buildLesson'] as (chapter: unknown) => unknown
    const lessonLines = lesson['lessonLines'] as (lesson: unknown) => string[]
    const lessons = (courses['COURSES'] as readonly { id: string }[]).flatMap((course) =>
      compile(course).chapters.map((compiled) => ({
        course: course.id,
        chapter: compiled.chapter.id,
        lines: lessonLines(buildLesson(compiled)),
      })),
    )
    // The welcome's few lines go first: every new player hears them before any lesson.
    const chapters = [
      { course: APP_LINES, chapter: 'welcome', lines: welcome['WELCOME_LINES'] as readonly string[] },
      ...lessons,
    ]
    return {
      chapters,
      speakable: speech['speakable'],
      voice: (coach['COACH'] as { voice: GeminiVoice }).voice,
    }
  } finally {
    await server.close()
  }
}

/** A Gemini key from the environment or .env.local: `GEMINI_API_KEY` unless another is named. */
export async function readApiKey(name = 'GEMINI_API_KEY'): Promise<string | undefined> {
  if (process.env[name]) return process.env[name]
  return envValue(await readFile('.env.local', 'utf8').catch(() => ''), name)
}

export const missingKey = (name = 'GEMINI_API_KEY') =>
  `Put ${name}=... in .env.local first (a key from https://aistudio.google.com/apikey).`

export const MISSING_KEY = missingKey()

export const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  )

/** Writes through a temporary file, so an interrupted run never leaves half a recording. */
export async function writeAtomically(path: string, data: string | Uint8Array) {
  await writeFile(`${path}.tmp`, data)
  await rename(`${path}.tmp`, path)
}
