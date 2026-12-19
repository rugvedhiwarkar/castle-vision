/**
 * Checks a lesson of the course Middlegame: Foundation with Stockfish and logs where it came from
 * (docs/plans/middlegame-course.md, "Teaching" and "Provenance log"); the rules are in
 * scripts/lib/checkLesson.ts.
 *
 *   node scripts/check-middlegame-lesson.ts <chapter id>
 *
 * Writes public/data/middlegame/<chapter>.lesson.provenance.json. Exits with status 1 when anything
 * is reported.
 */
import { runLessonCheck } from './lib/checkLesson.ts'

const chapterId = process.argv[2]
if (!chapterId) throw new Error('Name a chapter: node scripts/check-middlegame-lesson.ts scan')

await runLessonCheck({
  courseId: 'middlegame-foundation',
  chapterId,
  tolerance: 50,
  sources: 'scripts/data/middlegame-lessons.json',
  outputDir: 'public/data/middlegame',
  depth: Number(process.env['CHECK_DEPTH'] ?? 18),
})
