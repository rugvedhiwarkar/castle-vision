import { applyMove, applySan, INITIAL_FEN, positionKey, sideToMove } from '@/lib/chess/position'
import { parsePgnGames, type PgnNode, type PgnShape } from '@/lib/chess/pgn'
import type { Color } from '@/lib/chess/square'
import { parseUci, sameMove, toUci, type UciMove } from '@/lib/chess/uci'
import { chapterSide, isReviewed, type Course, type CourseChapter } from './course'

/**
 * Compiles a course's annotated PGN into what the trainer works with: the study lines
 * (every path from the start to a leaf) and the cards (every position where the player
 * is to move, with the move the course plays there). Cards are keyed by position, so a
 * position reached by two move orders, in one chapter or across chapters, is one card.
 */

export interface LineMove {
  san: string
  uci: UciMove
  fenBefore: string
  fenAfter: string
  /** Text shown before the move is played (the opening comment of a variation). */
  intro: string
  introShapes: readonly PgnShape[]
  comment: string
  shapes: readonly PgnShape[]
  /** `shapes` by paragraph of `comment`: each paragraph's bubble shows its own drawings. */
  paragraphShapes: readonly (readonly PgnShape[])[]
  /** Annotation glyphs; `!?` (5) marks a deliberate choice the engine may not rank first. */
  nags: readonly number[]
  /**
   * `[%ask …]`: the lesson asks this question instead of showing the move, because earlier
   * explanations let the player work it out. Only the player's moves can be questions.
   */
  question: string | null
  /**
   * `[%guess …]`: the player guesses a master's move. Any move is an answer: the master's scores
   * full points, one of `near` some, any other none, and the game goes on with the master's move.
   * Only the player's moves can be guessed.
   */
  guess: string | null
  /** `[%near …]` (UCI): the moves Stockfish rates nearly as good as a guessed move. */
  near: readonly UciMove[]
  /** `[%quiz …]` with `[%why …]`: a written question asked once the move is on the board. */
  quiz: Quiz | null
  /** Whether the player, rather than the opponent, makes this move. */
  byPlayer: boolean
}

/**
 * A question with written choices, one of them right: the structure quiz of
 * docs/plans/opening-principles-advanced-course.md ("Inside a chapter"). Written in PGN as
 * `[%quiz Question|*The right choice|A wrong one|Another]`, its explanation as `[%why …]`.
 */
export interface Quiz {
  question: string
  choices: readonly QuizChoice[]
  explanation: string
}

export interface QuizChoice {
  text: string
  right: boolean
}

/** Reads a `[%quiz …]` command; null when it is not a question with two or more choices, one right. */
export function parseQuiz(command: string, explanation: string): Quiz | null {
  const [question, ...options] = command.split('|').map((part) => part.trim())
  const choices = options.map((option) =>
    option.startsWith('*') ? { text: option.slice(1).trim(), right: true } : { text: option, right: false },
  )
  const valid =
    question !== undefined &&
    question !== '' &&
    choices.length >= 2 &&
    choices.every((choice) => choice.text !== '') &&
    choices.filter((choice) => choice.right).length === 1
  return valid ? { question, choices, explanation } : null
}

export interface StudyLine {
  /** `<chapter id>/<1-based index>`, stable while the chapter's variations keep their order. */
  id: string
  chapterId: string
  moves: readonly LineMove[]
}

export interface Card {
  /** `<position key>|<uci>`: the same position and move in any course is the same card. */
  id: string
  positionKey: string
  fen: string
  san: string
  uci: UciMove
  fenAfter: string
  chapterId: string
  /** The moves leading to the position, where the course first reaches it: context for drills. */
  history: readonly LineMove[]
  /** The course's explanation of the move. */
  comment: string
  /** The side that plays the move: board orientation in drills. */
  side: Color
  /** Whether the move comes back in the daily review (every repertoire move; a lesson's questions). */
  reviewed: boolean
}

export interface CompiledChapter {
  chapter: CourseChapter
  /** The comment written before the first move: the chapter's introduction. */
  intro: string
  introShapes: readonly PgnShape[]
  /** `introShapes` by paragraph of `intro`. */
  introParagraphShapes: readonly (readonly PgnShape[])[]
  lines: readonly StudyLine[]
  /** In teaching order: the main line first, then each variation as it branches off. */
  cards: readonly Card[]
  /** The moves every line of the chapter shares; for a single line, the whole line. */
  trunk: readonly LineMove[]
}

export interface Repertoire {
  course: Course
  /** Chapters that have been written; planned ones are left out. */
  chapters: readonly CompiledChapter[]
  /** Every card once, in teaching order. */
  cards: readonly Card[]
}

export class CourseError extends Error {
  override name = 'CourseError'
}

export const cardId = (fen: string, uci: UciMove): string => `${positionKey(fen)}|${toUci(uci)}`

interface Walk {
  chapterId: string
  side: Color
  /** A demo chapter: every move is the coach's. */
  demo: boolean
  kind: Course['kind']
  lines: StudyLine[]
  cards: Card[]
  cardIds: Set<string>
  /** Position key → the player's move there, to reject contradictory chapters. */
  playerMoves: Map<string, { san: string; where: string }>
}

/** The `[%near …]` moves, each checked to be legal where the guess is asked. */
function nearMoves(command: string | undefined, fen: string, chapterId: string, san: string): UciMove[] {
  if (!command) return []
  return command.split(' ').map((uci) => {
    const move = parseUci(uci)
    if (!applyMove(fen, move)) {
      throw new CourseError(`Chapter "${chapterId}": near move ${uci} at ${san} is not legal there`)
    }
    return move
  })
}

function quizOf(commands: Readonly<Record<string, string>>, chapterId: string, san: string): Quiz | null {
  const command = commands['quiz']
  if (command === undefined) return null
  const quiz = parseQuiz(command, commands['why'] ?? '')
  if (!quiz) {
    throw new CourseError(
      `Chapter "${chapterId}": the quiz after ${san} needs a question and two or more choices, one marked *`,
    )
  }
  return quiz
}

const describePath = (moves: readonly LineMove[]): string =>
  moves.map((move) => move.san).join(' ') || 'the start'

function walk(nodes: readonly PgnNode[], fen: string, path: LineMove[], state: Walk): void {
  if (nodes.length === 0) {
    if (path.length === 0) throw new CourseError(`Chapter "${state.chapterId}" has no moves`)
    state.lines.push({
      id: `${state.chapterId}/${state.lines.length + 1}`,
      chapterId: state.chapterId,
      moves: path,
    })
    return
  }
  const byPlayer = !state.demo && sideToMove(fen) === state.side
  for (const node of nodes) {
    const applied = applySan(fen, node.san)
    if (!applied) {
      throw new CourseError(
        `Chapter "${state.chapterId}": illegal move ${node.san} after ${describePath(path)}`,
      )
    }
    const move: LineMove = {
      san: applied.san,
      uci: applied.uci,
      fenBefore: fen,
      fenAfter: applied.fen,
      intro: node.intro,
      introShapes: node.introShapes,
      comment: node.comment,
      shapes: node.shapes,
      paragraphShapes: node.paragraphShapes,
      nags: node.nags,
      question: node.commands['ask'] ?? null,
      guess: node.commands['guess'] ?? null,
      near: nearMoves(node.commands['near'], fen, state.chapterId, applied.san),
      quiz: quizOf(node.commands, state.chapterId, applied.san),
      byPlayer,
    }
    if ((move.question !== null || move.guess !== null) && !byPlayer) {
      throw new CourseError(
        `Chapter "${state.chapterId}": ${applied.san} is the opponent's move and cannot be a question`,
      )
    }
    if (move.question !== null && move.guess !== null) {
      throw new CourseError(`Chapter "${state.chapterId}": ${applied.san} is both a question and a guess`)
    }
    if (move.near.some((near) => sameMove(near, applied.uci))) {
      throw new CourseError(`Chapter "${state.chapterId}": ${applied.san} lists itself among its near moves`)
    }
    if (byPlayer) {
      const key = positionKey(fen)
      const where = `${describePath(path)}, ${applied.san}`
      const previous = state.playerMoves.get(key)
      // A repertoire answers each position one way; lessons' example games need not agree.
      if (state.kind === 'repertoire' && previous && previous.san !== applied.san) {
        throw new CourseError(
          `Chapter "${state.chapterId}" plays ${applied.san} where the course already plays ${previous.san} (${previous.where})`,
        )
      }
      state.playerMoves.set(key, { san: applied.san, where })
      const id = cardId(fen, applied.uci)
      if (!state.cardIds.has(id)) {
        state.cardIds.add(id)
        state.cards.push({
          id,
          positionKey: key,
          fen,
          san: applied.san,
          uci: applied.uci,
          fenAfter: applied.fen,
          chapterId: state.chapterId,
          history: path,
          comment: node.comment,
          side: state.side,
          reviewed: isReviewed({ kind: state.kind }, move.question),
        })
      }
    }
    walk(node.children, applied.fen, [...path, move], state)
  }
}

function sharedMoves(lines: readonly StudyLine[]): readonly LineMove[] {
  const [first, ...rest] = lines
  if (!first) return []
  let shared = first.moves.length
  for (const line of rest) {
    let i = 0
    while (i < shared && line.moves[i]?.san === first.moves[i]?.san) i += 1
    shared = i
  }
  return first.moves.slice(0, shared)
}

/** Throws {@link CourseError} for illegal moves or chapters that contradict each other. */
export function compileCourse(course: Course): Repertoire {
  const playerMoves: Walk['playerMoves'] = new Map()
  const chapters: CompiledChapter[] = []
  const seen = new Set<string>()
  const cards: Card[] = []

  for (const chapter of course.chapters) {
    if (chapter.pgn === undefined) continue
    const [game, ...examples] = parsePgnGames(chapter.pgn)
    if (!game) throw new CourseError(`Chapter "${chapter.id}" has no moves`)
    const state: Walk = {
      chapterId: chapter.id,
      side: chapterSide(course, chapter),
      demo: chapter.demo === true,
      kind: course.kind,
      lines: [],
      cards: [],
      cardIds: new Set(),
      playerMoves,
    }
    walk(game.children, game.headers['FEN'] ?? INITIAL_FEN, [], state)
    // Further games are further example positions; each one's opening comment introduces it.
    for (const example of examples) {
      const children = example.children.map((node) => ({
        ...node,
        intro: [example.comment, node.intro].filter(Boolean).join('\n\n'),
        introShapes: [...example.shapes, ...node.introShapes],
      }))
      walk(children, example.headers['FEN'] ?? INITIAL_FEN, [], state)
    }
    chapters.push({
      chapter,
      intro: game.comment,
      introShapes: game.shapes,
      introParagraphShapes: game.paragraphShapes,
      lines: state.lines,
      cards: state.cards,
      trunk: sharedMoves(state.lines),
    })
    for (const card of state.cards) {
      if (seen.has(card.id)) continue
      seen.add(card.id)
      cards.push(card)
    }
  }
  return { course, chapters, cards }
}

const compiled = new WeakMap<Course, Repertoire>()

/** {@link compileCourse}, once per course object: courses are static, so this never goes stale. */
export function repertoireFor(course: Course): Repertoire {
  let repertoire = compiled.get(course)
  if (!repertoire) {
    repertoire = compileCourse(course)
    compiled.set(course, repertoire)
  }
  return repertoire
}
