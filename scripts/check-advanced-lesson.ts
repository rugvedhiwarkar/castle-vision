/**
 * Checks a lesson of the course Opening Principles: Advanced with Stockfish and logs where it came
 * from (docs/plans/opening-principles-advanced-course.md, "Provenance log"); the rules, the guesses'
 * near moves included, are in scripts/lib/checkLesson.ts.
 *
 *   node scripts/check-advanced-lesson.ts <chapter id>
 *
 * Writes public/data/opening-principles/advanced/<chapter>.lesson.provenance.json. Exits with
 * status 1 when anything is reported.
 */
import { runLessonCheck } from './lib/checkLesson.ts'

const chapterId = process.argv[2]
if (!chapterId) throw new Error('Name a chapter: node scripts/check-advanced-lesson.ts tempi')

await runLessonCheck({
  courseId: 'opening-principles-advanced',
  chapterId,
  tolerance: 33,
  sources: 'scripts/data/opening-principles-advanced/lessons.json',
  outputDir: 'public/data/opening-principles/advanced',
  depth: Number(process.env['CHECK_DEPTH'] ?? 18),
})
