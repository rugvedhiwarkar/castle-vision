/**
 * Checking a lesson chapter with Stockfish and logging where it came from, shared by the lesson
 * courses' check scripts (docs/plans/middlegame-course.md and
 * docs/plans/opening-principles-advanced-course.md, "Provenance log").
 *
 * Every move of the lesson is searched from the position before it. A move the player makes must
 * be the engine's choice or within the tolerance, unless the PGN marks it `!?` (a move shown for
 * its idea) or it belongs to a master game, a line with moves to guess (the game is what it is); a
 * player's move marked `?` or `?!` is a side line showing what goes wrong, and must lose more than
 * the tolerance. The coach's own moves are
 * the opponent's and may be anything, but a move marked `?` or `?!` must really lose something: it
 * is the tempting mistake the lesson punishes. For a guess, every legal move is scored and the
 * moves nearly as good as the master's must be exactly those its `[%near …]` lists. Writes
 * `<outputDir>/<chapter>.lesson.provenance.json`; returns the problems found.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Chess } from 'chess.js'
import { createServer } from 'vite'
import { scoreAllMoves, scoreOfLine } from './scoreMoves.ts'
import { startStockfish } from './stockfish.ts'

const NAG_MISTAKE = 2
const NAG_DUBIOUS = 6
const NAG_BLUNDER = 4
const NAG_INTERESTING = 5
const MISTAKE_CP = 100
/** A guess's near moves are searched a little less deeply: every legal move is scored. */
const GUESS_DEPTH = 16
/**
 * A move "nearly as good" as the master's (docs/plans/opening-principles-advanced-course.md, "Guess
 * the master's move"): within a third of a pawn, or, when both are winning by more than three
 * pawns, keeping four fifths of the master's advantage.
 */
export const NEAR_CP = 33
const WINNING_CP = 300

export const isNear = (master: number, move: number): boolean =>
  master - move <= NEAR_CP || (master > WINNING_CP && move > WINNING_CP && move >= master * 0.8)

interface LineMove {
  san: string
  uci: { from: string; to: string; promotion?: string }
  fenBefore: string
  nags: readonly number[]
  byPlayer: boolean
  question: string | null
  guess: string | null
  near: readonly { from: string; to: string; promotion?: string }[]
}
interface Repertoire {
  chapters: readonly {
    chapter: { id: string; title: string }
    lines: readonly { id: string; moves: readonly LineMove[] }[]
  }[]
}

export interface LessonCheck {
  courseId: string
  chapterId: string
  /** How far below the engine's choice the player's own moves may fall. */
  tolerance: number
  /** JSON of each chapter's sources (master games and the two sources checked), by chapter id. */
  sources: string
  outputDir: string
  depth: number
}

const uciOf = ({ from, to, promotion }: LineMove['uci']) => `${from}${to}${promotion ?? ''}`

export async function checkLesson({
  courseId,
  chapterId,
  tolerance,
  sources,
  outputDir,
  depth,
}: LessonCheck): Promise<string[]> {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  })
  const engine = await startStockfish()
  try {
    const { findCourse } = (await server.ssrLoadModule('/src/features/openings/courses/index.ts')) as {
      findCourse(id: string): unknown
    }
    const { repertoireFor } = (await server.ssrLoadModule('/src/features/openings/repertoire.ts')) as {
      repertoireFor(course: unknown): Repertoire
    }
    const compiled = repertoireFor(findCourse(courseId)).chapters.find(
      ({ chapter }) => chapter.id === chapterId,
    )
    if (!compiled) throw new Error(`No written chapter ${chapterId} in ${courseId}`)
    const problems: string[] = []
    const lines = []
    // A line shares its first moves with the lines before it: each position is searched once.
    const searched = new Map<string, { score: number; best: number; bestSan: string }>()
    for (const line of compiled.lines) {
      const moves = []
      const masterGame = line.moves.some((move) => move.guess !== null)
      for (const move of line.moves) {
        const key = `${move.fenBefore}|${move.san}`
        let found = searched.get(key)
        if (!found) {
          // One search at a time: the engine is shared.
          // oxlint-disable-next-line no-await-in-loop
          const [top] = await engine.analyse(move.fenBefore, { depth, multiPv: 1 })
          const after = new Chess(move.fenBefore)
          after.move(move.san)
          const reply = after.isGameOver()
            ? undefined
            : // oxlint-disable-next-line no-await-in-loop
              (await engine.analyse(after.fen(), { depth, multiPv: 1 }))[0]
          const score = after.isCheckmate() ? 9_999 : reply ? -scoreOfLine(reply) : 0
          const best = top ? scoreOfLine(top) : score
          const bestSan = top
            ? new Chess(move.fenBefore).move({
                from: top.move.slice(0, 2),
                to: top.move.slice(2, 4),
                promotion: top.move.slice(4) || undefined,
              }).san
            : ''
          found = { score, best, bestSan }
          searched.set(key, found)
        }
        const { score, best, bestSan } = found
        const loss = Math.max(0, best - score)
        const label = `${line.id} ${move.san}`
        const marked = [NAG_MISTAKE, NAG_DUBIOUS, NAG_BLUNDER].some((nag) => move.nags.includes(nag))
        // The engine's own choice can score differently on a second search; it is still its choice.
        // A player's move marked as a mistake is one shown in a side line, to say what goes wrong.
        if (move.byPlayer && marked && loss <= tolerance)
          problems.push(`${label}: shown as a mistake but loses only ${loss} (best ${bestSan})`)
        if (
          move.byPlayer &&
          !marked &&
          !masterGame &&
          bestSan !== move.san &&
          loss > tolerance &&
          !move.nags.includes(NAG_INTERESTING)
        )
          problems.push(`${label}: loses ${loss} against ${bestSan} (${best})`)
        if (!move.byPlayer && marked && loss < MISTAKE_CP)
          problems.push(`${label}: marked as a mistake but loses only ${loss} (best ${bestSan})`)
        let near: string[] | undefined
        if (move.guess !== null) {
          // oxlint-disable-next-line no-await-in-loop
          const scores = await scoreAllMoves(engine, move.fenBefore, GUESS_DEPTH)
          const master = scores[uciOf(move.uci)] ?? score
          near = Object.entries(scores)
            .filter(([uci, value]) => uci !== uciOf(move.uci) && isNear(master, value))
            .toSorted(([, a], [, b]) => b - a)
            .map(([uci]) => uci)
          const written = move.near.map(uciOf).toSorted()
          if (written.join(' ') !== near.toSorted().join(' '))
            problems.push(
              `${label}: [%near ${near.join(' ')}] expected, the PGN has [%near ${written.join(' ')}]`,
            )
        }
        console.log(
          `${move.byPlayer ? 'you' : 'me '} ${label.padEnd(24)} score ${score}  best ${bestSan} (${best})  loss ${loss}${move.question ? '  [asked]' : ''}${near ? `  [guess; near: ${near.join(' ') || '-'}]` : ''}`,
        )
        moves.push({
          san: move.san,
          uci: uciOf(move.uci),
          by: move.byPlayer ? 'player' : 'coach',
          score,
          best: bestSan,
          bestScore: best,
          ...(near ? { near } : {}),
        })
      }
      lines.push({ line: line.id, start: line.moves[0]?.fenBefore, moves })
    }
    const chapterSources = JSON.parse(await readFile(resolve(sources), 'utf8')) as Record<string, unknown>
    await mkdir(resolve(outputDir), { recursive: true })
    await writeFile(
      resolve(outputDir, `${chapterId}.lesson.provenance.json`),
      `${JSON.stringify(
        {
          chapter: chapterId,
          title: compiled.chapter.title,
          date: new Date().toISOString().slice(0, 10),
          engine: `Stockfish 19 lite (stockfish.js), depth ${depth}; guesses: every legal move at depth ${GUESS_DEPTH}`,
          sources: chapterSources[chapterId] ?? null,
          lines,
        },
        null,
        2,
      )}\n`,
    )
    return problems
  } finally {
    engine.quit()
    await server.close()
  }
}

/** Runs a check from the command line and reports the problems; exits with 1 when there are any. */
export async function runLessonCheck(check: LessonCheck): Promise<void> {
  const problems = await checkLesson(check)
  if (problems.length > 0) {
    console.error(`\n${problems.length} problem(s):\n${problems.join('\n')}`)
    process.exitCode = 1
  } else console.log('\nEvery move checks out.')
}
