import type { MotifId } from '@/features/middlegame/motifs'
import type { RuleId } from '@/features/middlegame/rules'
import type { PrincipleId } from '@/features/principles/catalogue'
import type { Color } from '@/lib/chess/square'

/**
 * A course is hand-written study material: chapters of annotated PGN. Comments carry the
 * teaching text and `[%cal]`/`[%csl]` the arrows, so a chapter can be opened, checked and
 * edited in any chess program.
 *
 * An opening course is a repertoire: one side, every move of it learnt and reviewed. A
 * lesson course (the middlegame, the endgame) teaches ideas through example positions: each
 * chapter may take either side and start from its own position (a `[FEN]` header), and
 * only its `[%ask]` questions, the key ideas, come back in the daily review.
 */

/** Where a course is listed on the Courses page. */
export type CourseCategory = 'basics' | 'openings' | 'middlegame' | 'endgames' | 'books'

export type CourseKind = 'repertoire' | 'lessons'

/**
 * The points a chapter ends on, for rereading before a game: three to five short lines in all
 * (docs/plans/vienna-course.md, "Scripts"). The groups are named per course (`recapHeadings`).
 */
export interface ChapterRecap {
  keyMoves: readonly string[]
  plan: readonly string[]
  avoid: readonly string[]
}

export interface CourseChapter {
  /** Stable identifier; progress is keyed by position, so renaming a chapter loses nothing. */
  id: string
  title: string
  /** The plans and ideas of the chapter, in a sentence or two. */
  summary: string
  /** Annotated PGN, from the initial position or a `[FEN]` header; absent while still being written. */
  pgn?: string
  /** The side the player takes in this chapter, when it differs from the course's. */
  side?: Color
  /** The chapter's summary screen; absent for chapters without one. */
  recap?: ChapterRecap
  /**
   * An endgame chapter's practice: the ending (an id from `features/endgames/catalogue.ts`)
   * whose drills and play-outs follow the lesson.
   */
  practice?: string
  /**
   * An opening-principles chapter's practice (docs/plans/opening-principles-course.md): the rules
   * it teaches, which put Exercises and Play out on its card, and its exercise set in the pool.
   */
  principles?: ChapterPrinciples
  /** A middlegame chapter's rules and practice (docs/plans/middlegame-course.md, "Inside a chapter"). */
  middlegame?: ChapterMiddlegame
  /** A First Moves chapter's practice (docs/plans/beginner-course.md, "Inside a chapter"). */
  basics?: ChapterBasics
  /** A test chapter: positions mixed from its endings or rules, scored. */
  test?: ChapterTest
  /**
   * A demo: the coach plays both sides by himself while he explains, and the player watches,
   * pauses, steps back and replays. Every move is his, so the chapter teaches no cards, and
   * every comment is said after its move.
   */
  demo?: boolean
}

export interface ChapterPrinciples {
  /** The rules the chapter adds to the player's list, first the one its play-out keeps in force. */
  rules: readonly [PrincipleId, ...PrincipleId[]]
  /** The chapter's set in the exercise pool (the `set` of its exercises). */
  exercises: string
  /** Whether the chapter's play-out has the opponent break rules for the player to punish. */
  ruleBreaker?: boolean
  /** Where the play-out starts, when not from the first move: a named opening. */
  opening?: OpeningStart
}

/**
 * A play-out from a named opening (docs/plans/opening-principles-advanced-course.md, "Inside a
 * chapter"): the opening's moves are on the board, and the game goes on against Maia to a set move.
 */
export interface OpeningStart {
  /** The opening's name, as the coach says it. */
  name: string
  /** Its moves from the start, in SAN, ending with the opponent's move: the player is to move. */
  moves: readonly string[]
  /** The move the game is played to, the player's move of that number included. */
  untilMove: number
  /** What the game asks of the player, in a sentence. */
  goal: string
}

export interface ChapterMiddlegame {
  /** The rules the chapter adds to the course's list; the first names its review card. */
  rules?: readonly RuleId[]
  /** Its "find the move" exercises: the `set`s in the pool. */
  exercises?: readonly string[]
  /** Its puzzle practice: the motifs, which also set where "practise more" leads. */
  puzzles?: readonly MotifId[]
  /** A game against Maia from a lesson's position. */
  playout?: { fen: string; moves: number; goal: string }
}

export interface ChapterBasics {
  /** Its exercise set (`features/basics/sets.ts`). */
  exercises?: string
  /** Whether the chapter ends with a first real game against the gentle opponent. */
  firstGame?: boolean
}

/** A run of neighbouring chapters, folded under its title in the course list. */
export interface CoursePart {
  title: string
  /** Chapter ids, in the course's order. A chapter in no part stands on its own in the list. */
  chapters: readonly string[]
  /** The motifs of a Woodpecker set started from the part. */
  woodpecker?: readonly MotifId[]
}

/** Drawings a course's lessons add to the board (docs/plans/opening-principles-course.md, "Board drawings"). */
export type BoardAid =
  /** The centre squares shaded while the coach talks about the centre. */
  | 'centre'
  /** Loose pieces circled in red while the coach talks about them. */
  | 'danger'
  /** The development counter beside the board. */
  | 'development'

/**
 * A test chapter: positions mixed from endings (endgame courses), opening rules' or middlegame
 * exercises, or a repertoire's own chapters.
 */
export interface ChapterTest {
  /** Repertoire chapters whose moves the positions come from. */
  chapters?: readonly string[]
  /** Ids from the endgame catalogue. */
  endings?: readonly string[]
  /** Opening rules whose exercise pools the positions come from. */
  rules?: readonly PrincipleId[]
  /** Middlegame exercise sets the positions come from. */
  sets?: readonly string[]
  /** First Moves exercise sets the positions come from. */
  basics?: readonly string[]
  positions: number
}

/**
 * A move tree built from data (`npm run build:tree`), not yet written up as lessons: the
 * owner reviews it on the board before any commentary. Loaded on demand, and absent from
 * shared builds.
 */
export interface CourseDraft {
  id: string
  title: string
  /** The bare PGN tree and its provenance log (unvalidated JSON). */
  load: () => Promise<{ pgn: string; provenance: unknown }>
}

/** What a course calls the three groups of its chapter summaries. */
export interface RecapHeadings {
  keyMoves: string
  plan: string
  avoid: string
}

/** The opening courses' headings, used unless a course names its own. */
export const DEFAULT_RECAP_HEADINGS: RecapHeadings = {
  keyMoves: 'Key moves',
  plan: 'Your plan',
  avoid: 'What to avoid',
}

export interface Course {
  id: string
  title: string
  category: CourseCategory
  kind: CourseKind
  /** The side the player learns (for a lesson course, the side its chapters take unless they say). */
  side: Color
  /** The ratings the course is written for, as its plan agreed. */
  level: CourseLevel
  /** One line for the course card. */
  tagline: string
  description: string
  chapters: readonly CourseChapter[]
  drafts?: readonly CourseDraft[]
  /** Headings of the chapter summaries; the opening courses' when absent. */
  recapHeadings?: RecapHeadings
  /** Drawings the lessons add to the board. */
  boardAids?: readonly BoardAid[]
  /** Terms explained on the course page, for courses aimed at beginners. */
  glossary?: readonly GlossaryEntry[]
  /** Where the course's ideas, games and positions come from, listed on the course page. */
  sources?: readonly string[]
  /**
   * The first number of the course's rule list on the course page, when it continues another
   * course's list (Opening Principles: Advanced goes on from Foundation's rule 14).
   */
  firstRule?: number
  parts?: readonly CoursePart[]
}

export interface CourseLevel {
  min: number
  max: number
}

/** Whether a player at `rating` is someone the course was written for. */
export const suitsLevel = (course: Pick<Course, 'level'>, rating: number): boolean =>
  rating >= course.level.min && rating <= course.level.max

export interface GlossaryEntry {
  term: string
  meaning: string
}

/** A part is ready for what it offers once every one of its lessons is written. */
export const isPartWritten = (course: Pick<Course, 'chapters'>, part: CoursePart): boolean =>
  part.chapters.every((id) =>
    course.chapters.some((chapter) => chapter.id === id && (chapter.pgn || chapter.test)),
  )

/** The side the player takes in `chapter`. */
export const chapterSide = (course: Pick<Course, 'side'>, chapter: Pick<CourseChapter, 'side'>): Color =>
  chapter.side ?? course.side

/** Whether a move of the course belongs in the daily review: all of a repertoire, a lesson's questions. */
export const isReviewed = (course: Pick<Course, 'kind'>, question: string | null): boolean =>
  course.kind === 'repertoire' || question !== null
