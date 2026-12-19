import type { PgnShape } from '@/lib/chess/pgn'
import type { Color, Square } from '@/lib/chess/square'
import { sameMove, type UciMove } from '@/lib/chess/uci'
import { findMentions } from './mentions'
import { formatMoves } from './notation'
import { cardId, type CompiledChapter, type LineMove, type Quiz, type StudyLine } from './repertoire'
import type { Grade } from './srs'

/**
 * A lesson is a lecture by the coach, line by line through a chapter (see the teaching
 * rules in docs/plans/openings.md). The coach plays the opponent's side himself and speaks in
 * the first person, so his own lines name and explain his moves; the lesson adds no labels.
 * Each line becomes a segment of beats: the coach talks;
 * the opponent's moves are played and explained; the player's moves are explained and
 * shown with an arrow, then played by the player, unless the chapter marks one as a
 * question the player can work out, or as a master's move to guess (any move answers, the
 * master's scores best). A move may be followed by a written quiz with choices. Later lines
 * start where they branch off the lines
 * already taught, so shared moves are never repeated. Comments with several paragraphs
 * become several bubbles. The state is a plain reducer; the hook supplies time, storage and
 * the daily allowance.
 */

export type Beat =
  /** The coach talks; waits for Next. `previousFen`: the position before `lastMove`. */
  | {
      kind: 'say'
      fen: string
      lastMove: UciMove | null
      previousFen: string | null
      text: string
      shapes: readonly PgnShape[]
    }
  /** The opponent's move, then the coach's explanation of it (if any). */
  | { kind: 'reply'; move: LineMove; text: string; shapes: readonly PgnShape[] }
  /**
   * The player plays one of the course's moves. `show`: explained (`prompt`) and shown with
   * an arrow. `question`: asked (`prompt`), with hints on request, then explained (`explanation`).
   * `guess`: asked (`prompt`) without hints; any move answers, scored against the master's.
   * `shapes`: the author's drawings for the shown move's prompt, or for a question's
   * explanation (never for the question itself, which they could give away).
   */
  | {
      kind: 'play'
      move: LineMove
      cardId: string
      lastMove: UciMove | null
      /** The position before `lastMove`. */
      previousFen: string | null
      mode: 'show' | 'question' | 'guess'
      prompt: string
      explanation: string
      shapes: readonly PgnShape[]
    }
  /** A written question about the position on the board, answered by picking one of its choices. */
  | {
      kind: 'choose'
      fen: string
      lastMove: UciMove
      previousFen: string
      quiz: Quiz
    }

export interface Segment {
  line: StudyLine
  /** 1-based position of the line in its chapter. */
  lineNumber: number
  beats: readonly Beat[]
  /** The cards this segment teaches. */
  cardIds: readonly string[]
}

export interface Lesson {
  segments: readonly Segment[]
  /** Lines in the chapter, including any the lesson skips. */
  lineCount: number
}

/** Moves two lines share from their start: the same moves from the same positions. */
const sharedPrefix = (a: StudyLine, b: StudyLine): number => {
  let i = 0
  while (
    i < a.moves.length &&
    i < b.moves.length &&
    a.moves[i]?.san === b.moves[i]?.san &&
    a.moves[i]?.fenBefore === b.moves[i]?.fenBefore
  )
    i += 1
  return i
}

/** Where a line leaves the lines before it: the index of its first new move. */
function branchPly(lines: readonly StudyLine[], index: number): number {
  const line = lines[index]
  if (!line) return 0
  let ply = 0
  for (const earlier of lines.slice(0, index)) ply = Math.max(ply, sharedPrefix(line, earlier))
  return Math.min(ply, line.moves.length - 1)
}

const joinText = (...parts: string[]): string => parts.filter(Boolean).join(' ')

/** One bubble's worth of a comment, with the drawings written in it. */
interface Paragraph {
  text: string
  shapes: readonly PgnShape[]
}

const NO_SHAPES: readonly PgnShape[] = []

/**
 * A comment's paragraphs (separate PGN comments), each one bubble; `shapes[i]` are the
 * drawings of paragraph `i`.
 */
const paragraphsOf = (text: string, shapes: readonly (readonly PgnShape[])[] = []): Paragraph[] =>
  text
    .split('\n\n')
    .map((part, i) => ({ text: part.trim(), shapes: shapes[i] ?? NO_SHAPES }))
    .filter((paragraph) => paragraph.text !== '')

/** An introduction's paragraphs: its drawings go with the first. */
const introOf = (text: string, shapes: readonly PgnShape[]): Paragraph[] => paragraphsOf(text, [shapes])

function buildSegment(chapter: CompiledChapter, index: number): Segment | null {
  const line = chapter.lines[index]
  if (!line) return null
  const start = branchPly(chapter.lines, index)
  const first = line.moves[start]
  if (!first) return null
  const previous = line.moves[start - 1]
  const beats: Beat[] = []
  const cardIds: string[] = []

  const say = (fen: string, last: LineMove | undefined, paragraphs: readonly Paragraph[]) => {
    for (const { text, shapes } of paragraphs) {
      const lastMove = last?.uci ?? null
      beats.push({ kind: 'say', fen, lastMove, previousFen: last?.fenBefore ?? null, text, shapes })
    }
  }

  if (previous) {
    const [opening, ...rest] = introOf(first.intro, first.introShapes)
    const back = `Let's go back to the position after ${formatMoves([previous])}.`
    say(previous.fenAfter, previous, [
      { text: joinText(back, opening?.text ?? ''), shapes: opening?.shapes ?? NO_SHAPES },
      ...rest,
    ])
  } else {
    // The chapter's introduction opens its first line only; a later line from the start (a
    // new example position, or another first move) has its own introduction.
    const opening = index === 0
    const talk = [
      ...(opening ? paragraphsOf(chapter.intro, chapter.introParagraphShapes) : []),
      ...introOf(first.intro, first.introShapes),
    ]
    const fallback = { text: opening ? 'Let’s begin.' : 'Now another position.', shapes: NO_SHAPES }
    say(first.fenBefore, undefined, talk.length > 0 ? talk : [fallback])
  }

  const quizAfter = (move: LineMove) => {
    if (move.quiz)
      beats.push({
        kind: 'choose',
        fen: move.fenAfter,
        lastMove: move.uci,
        previousFen: move.fenBefore,
        quiz: move.quiz,
      })
  }

  line.moves.slice(start).forEach((move, offset) => {
    const before = line.moves[start + offset - 1]
    const lastMove = before?.uci ?? null
    const previousFen = before?.fenBefore ?? null
    if (offset > 0 && move.intro) say(move.fenBefore, before, introOf(move.intro, move.introShapes))
    const paragraphs = paragraphsOf(move.comment, move.paragraphShapes)
    const [head, ...tail] = paragraphs

    if (!move.byPlayer) {
      beats.push({ kind: 'reply', move, text: head?.text ?? '', shapes: head?.shapes ?? NO_SHAPES })
      say(move.fenAfter, move, tail)
      quizAfter(move)
      return
    }

    const id = cardId(move.fenBefore, move.uci)
    cardIds.push(id)
    const play = { kind: 'play', move, cardId: id, lastMove, previousFen } as const
    const asked = move.question ?? move.guess
    if (asked !== null) {
      beats.push({
        ...play,
        mode: move.guess !== null ? 'guess' : 'question',
        prompt: asked,
        explanation: head?.text ?? '',
        shapes: head?.shapes ?? NO_SHAPES,
      })
      say(move.fenAfter, move, tail)
    } else {
      // A long explanation is said first; its last paragraph goes with the arrow.
      say(move.fenBefore, before, paragraphs.slice(0, -1))
      const last = paragraphs.at(-1)
      beats.push({
        ...play,
        mode: 'show',
        prompt: last?.text ?? `Play ${move.san}.`,
        explanation: '',
        shapes: last?.shapes ?? NO_SHAPES,
      })
    }
    quizAfter(move)
  })

  return { line, lineNumber: index + 1, beats, cardIds }
}

/** Builds the lesson for a chapter; `include` picks which lines to teach (all by default). */
export function buildLesson(
  chapter: CompiledChapter,
  include: (line: StudyLine) => boolean = () => true,
): Lesson {
  const segments = chapter.lines.flatMap((line, index) => {
    if (!include(line)) return []
    const segment = buildSegment(chapter, index)
    return segment ? [segment] : []
  })
  return { segments, lineCount: chapter.lines.length }
}

export type Hint = 0 | 1 | 2

/** How close a guess came: the master's own move, one nearly as good, or neither. */
export type GuessResult = 'master' | 'near' | 'miss'

export interface LessonState {
  segment: number
  beat: number
  /** On a play beat: the course move has been played. */
  solved: boolean
  /** Wrong moves on the current play beat. */
  mistakes: number
  /** Questions only: 1 marks the piece to move, 2 shows the move. */
  hint: Hint
  /** Earned on questions, guesses and quizzes. */
  points: number
  /** On a guess, once played: how close it came. */
  guessed: GuessResult | null
  /** Points from guessing masters' moves, and the most they could have been. */
  guessPoints: number
  guessMax: number
  /** On a quiz: the wrong choices picked so far, by index. */
  wrongChoices: readonly number[]
  /** Stopped between lines because today's new moves are used up. */
  paused: boolean
  done: boolean
}

export type LessonAction =
  /** `limitReached`: whether today's allowance of new moves is spent. */
  | { type: 'next'; limitReached: boolean }
  | { type: 'move'; move: UciMove }
  | { type: 'choose'; index: number }
  | { type: 'hint' }
  | { type: 'back' }
  | { type: 'restartLine' }
  | { type: 'resume' }

export const initialLessonState = (lesson: Lesson): LessonState => ({
  segment: 0,
  beat: 0,
  solved: false,
  mistakes: 0,
  hint: 0,
  points: 0,
  guessed: null,
  guessPoints: 0,
  guessMax: 0,
  wrongChoices: [],
  paused: false,
  done: lesson.segments.length === 0,
})

export const MAX_POINTS = 10

/** Points for a guess (docs/plans/opening-principles-advanced-course.md, "Guess the master's move"). */
export const GUESS_POINTS: Readonly<Record<GuessResult, number>> = { master: MAX_POINTS, near: 5, miss: 0 }

/** How close `move` comes to the master's move on a guess beat. */
export const guessResult = (beat: { move: LineMove }, move: UciMove): GuessResult =>
  sameMove(move, beat.move.uci)
    ? 'master'
    : beat.move.near.some((near) => sameMove(near, move))
      ? 'near'
      : 'miss'

/**
 * Whether the guesses of a lesson went badly enough to bring its idea back for review: under half
 * the points there were.
 */
export const isLowGuessScore = (points: number, max: number): boolean => max > 0 && points < max / 2

/** Points for an answered question: full marks first time, less after mistakes or hints. */
export function pointsFor(mistakes: number, hint: Hint): number {
  if (hint === 2) return 2
  if (hint === 1 || mistakes > 0) return 5
  return MAX_POINTS
}

/** How playing a move in a lesson seeds its memory. */
export const lessonGrade = (mistakes: number, hint: Hint): Grade =>
  mistakes === 0 && hint === 0 ? 'good' : 'hard'

export const currentSegment = (lesson: Lesson, state: LessonState): Segment | undefined =>
  lesson.segments[state.segment]

export const currentBeat = (lesson: Lesson, state: LessonState): Beat | undefined =>
  currentSegment(lesson, state)?.beats[state.beat]

/**
 * What the lesson is waiting for. `auto` beats move on by themselves after a short pause; `choose`
 * waits for a quiz's answer.
 */
export type Waiting = 'next' | 'move' | 'choose' | 'auto' | 'paused' | 'done'

export function waitingFor(lesson: Lesson, state: LessonState): Waiting {
  if (state.done) return 'done'
  if (state.paused) return 'paused'
  const beat = currentBeat(lesson, state)
  if (!beat) return 'done'
  switch (beat.kind) {
    case 'say':
      return 'next'
    case 'reply':
      return beat.text ? 'next' : 'auto'
    case 'play':
      if (!state.solved) return 'move'
      return beat.mode !== 'show' && beat.explanation ? 'next' : 'auto'
    case 'choose':
      return state.solved ? 'next' : 'choose'
  }
}

/** Whether a hint is available: only questions have them; shown moves already have an arrow. */
export function canHint(lesson: Lesson, state: LessonState): boolean {
  const beat = currentBeat(lesson, state)
  return !state.paused && !state.solved && beat?.kind === 'play' && beat.mode === 'question' && state.hint < 2
}

const atBeat = (state: LessonState, segment: number, beat: number, solved = false): LessonState => ({
  ...state,
  segment,
  beat,
  solved,
  mistakes: 0,
  hint: 0,
  guessed: null,
  wrongChoices: [],
})

export function lessonReducer(lesson: Lesson, state: LessonState, action: LessonAction): LessonState {
  if (state.done) return state
  const beat = currentBeat(lesson, state)
  const segment = currentSegment(lesson, state)

  switch (action.type) {
    case 'next': {
      if (state.paused || !segment) return state
      if ((beat?.kind === 'play' || beat?.kind === 'choose') && !state.solved) return state
      if (state.beat + 1 < segment.beats.length) return atBeat(state, state.segment, state.beat + 1)
      if (state.segment + 1 >= lesson.segments.length) return { ...state, done: true }
      return { ...atBeat(state, state.segment + 1, 0), paused: action.limitReached }
    }
    case 'move': {
      if (state.paused || beat?.kind !== 'play' || state.solved) return state
      if (beat.mode === 'guess') {
        const guessed = guessResult(beat, action.move)
        const earned = GUESS_POINTS[guessed]
        return {
          ...state,
          solved: true,
          guessed,
          points: state.points + earned,
          guessPoints: state.guessPoints + earned,
          guessMax: state.guessMax + MAX_POINTS,
        }
      }
      if (sameMove(action.move, beat.move.uci)) {
        const earned = beat.mode === 'question' ? pointsFor(state.mistakes, state.hint) : 0
        return { ...state, solved: true, points: state.points + earned }
      }
      const mistakes = state.mistakes + 1
      if (beat.mode === 'show') return { ...state, mistakes }
      // Repeated misses reveal the answer step by step.
      const hint = Math.max(state.hint, Math.min(2, mistakes - 1)) as Hint
      return { ...state, mistakes, hint }
    }
    case 'choose': {
      if (state.paused || beat?.kind !== 'choose' || state.solved) return state
      const choice = beat.quiz.choices[action.index]
      if (!choice || state.wrongChoices.includes(action.index)) return state
      if (choice.right) {
        const wrong = state.wrongChoices.length
        const earned = pointsFor(wrong, wrong > 1 ? 2 : 0)
        return { ...state, solved: true, points: state.points + earned }
      }
      return { ...state, mistakes: state.mistakes + 1, wrongChoices: [...state.wrongChoices, action.index] }
    }
    case 'hint':
      if (!canHint(lesson, state)) return state
      return { ...state, hint: Math.min(2, state.hint + 1) as Hint }
    case 'back': {
      if (state.paused || state.beat === 0) return state
      const previous = segment?.beats[state.beat - 1]
      const answered = previous?.kind === 'play' || previous?.kind === 'choose'
      return atBeat(state, state.segment, state.beat - 1, answered)
    }
    case 'restartLine':
      if (state.paused) return state
      return atBeat(state, state.segment, 0)
    case 'resume':
      return state.paused ? { ...state, paused: false } : state
  }
}

export interface BoardView {
  fen: string
  lastMove: UciMove | null
  shapes: readonly PgnShape[]
  /** Squares the coach names in his current bubble, to tint. */
  squares: readonly Square[]
}

/*
 * The lessons' colours, for the coach's words and the course's own drawings alike: green is
 * the move to play (drawn by the lesson only), blue the player's moves and plans, yellow
 * (orange on the board) the coach's, red attacks, pins and checks.
 */
const PLAYER_BRUSH = 'blue'
const COACH_BRUSH = 'yellow'
const CHECK_BRUSH = 'red'

interface Scene {
  fen: string
  lastMove: UciMove | null
  previousFen: string | null
  /** Drawn by the course's author for this moment. */
  author: readonly PgnShape[]
  /** The lesson's own: the move to play, or a question's hints. */
  system: readonly PgnShape[]
  /** Whether the coach's words may draw arrows: not while a question waits, or they could give it away. */
  arrows: boolean
  /** Squares never tinted, though named: a waiting question's own move, which naming must not give away. */
  hidden: readonly Square[]
}

function sceneOf(beat: Beat, state: LessonState): Scene {
  switch (beat.kind) {
    case 'say':
      return {
        fen: beat.fen,
        lastMove: beat.lastMove,
        previousFen: beat.previousFen,
        author: beat.shapes,
        system: [],
        arrows: true,
        hidden: [],
      }
    case 'reply': {
      const { fenAfter, uci, fenBefore } = beat.move
      return {
        fen: fenAfter,
        lastMove: uci,
        previousFen: fenBefore,
        author: beat.shapes,
        system: [],
        arrows: true,
        hidden: [],
      }
    }
    case 'choose':
      return {
        fen: beat.fen,
        lastMove: beat.lastMove,
        previousFen: beat.previousFen,
        author: [],
        system: [],
        // Arrows from the coach's words could point at the answer before it is chosen.
        arrows: state.solved,
        hidden: [],
      }
    case 'play': {
      const { fenAfter, fenBefore, uci } = beat.move
      if (state.solved)
        return {
          fen: fenAfter,
          lastMove: uci,
          previousFen: fenBefore,
          author: beat.shapes,
          system: [],
          arrows: true,
          hidden: [],
        }
      const arrow: PgnShape = { orig: uci.from, dest: uci.to, brush: 'green' }
      const before = { fen: fenBefore, lastMove: beat.lastMove, previousFen: beat.previousFen }
      if (beat.mode === 'show')
        return { ...before, author: beat.shapes, system: [arrow], arrows: true, hidden: [] }
      const hint: PgnShape = { orig: uci.from, brush: 'green' }
      const hints: readonly PgnShape[] =
        beat.mode === 'guess' ? [] : state.hint === 2 ? [arrow] : state.hint === 1 ? [hint] : []
      return { ...before, author: [], system: hints, arrows: false, hidden: [uci.from, uci.to] }
    }
  }
}

/**
 * The board for the current beat, with what the coach's current bubble points at (see
 * {@link findMentions}) unless the author drew shapes for it: the author's drawings win.
 * `player` is the player's colour, so "your" and "my" in his words can be told apart.
 */
export function boardView(lesson: Lesson, state: LessonState, player: Color): BoardView | null {
  const beat = currentBeat(lesson, state)
  if (!beat) return null
  const scene = sceneOf(beat, state)
  const view = { fen: scene.fen, lastMove: scene.lastMove }
  const text = state.paused ? '' : (bubblesOf(beat, state, true, '').at(-1)?.text ?? '')
  if (scene.author.length > 0 || !text)
    return { ...view, shapes: [...scene.system, ...scene.author], squares: [] }

  const mentions = findMentions(text, { fen: scene.fen, player, previousFen: scene.previousFen })
  // The lesson's own marks already show their squares; the coach's words add only what they don't.
  const marked = new Set(
    scene.system.flatMap((shape) => (shape.dest ? [shape.orig, shape.dest] : [shape.orig])),
  )
  const arrows = scene.arrows
    ? mentions.arrows.filter(({ from, to }) => !(marked.has(from) && marked.has(to)))
    : []
  const checks = scene.arrows ? mentions.checks : []
  return {
    ...view,
    shapes: [
      ...scene.system,
      ...arrows.map(({ from, to, color }): PgnShape => ({
        orig: from,
        dest: to,
        brush: color === player ? PLAYER_BRUSH : COACH_BRUSH,
      })),
      ...checks.map(({ from, to }): PgnShape => ({ orig: from, dest: to, brush: CHECK_BRUSH })),
    ],
    squares: mentions.squares.filter((square) => !marked.has(square) && !scene.hidden.includes(square)),
  }
}

export type BubbleTone = 'coach' | 'prompt' | 'success' | 'warning'

export interface Bubble {
  /** Stable within a segment, for list keys. */
  id: string
  text: string
  tone: BubbleTone
}

/** The coach's fixed replies while the player looks for a move in a question, or a choice in a quiz. */
export const PROMPTS = {
  mistake: "That's not the move I'm looking for. Try again.",
  hint: "Here's a hint: move the piece I've marked.",
  wrongChoice: 'That’s not the one I’d pick. Look at the pawns again, and try another.',
} as const

/** What the coach says first after a guess, before explaining the move (a master's, or the lesson's). */
export const GUESS_VERDICTS: Readonly<Record<GuessResult, string>> = {
  master: 'That’s the move. Full marks.',
  near: 'Good too: Stockfish rates it nearly as strong. Half marks. Here’s the move.',
  miss: 'Not this time. Here’s the move.',
}

const showMoveText = (move: LineMove): string => `Play ${move.san}, the move my arrow shows.`
const followArrowText = (move: LineMove): string => `Not that one. Follow my arrow and play ${move.san}.`
/** After a question, the coach's explanation (which acknowledges the answer); bare notation if he has none. */
const solvedText = (move: LineMove, explanation: string): string => explanation || `${formatMoves([move])}!`

function questionText(state: LessonState, beat: Extract<Beat, { kind: 'play' }>): string {
  if (state.hint === 2) return showMoveText(beat.move)
  if (state.hint === 1) return PROMPTS.hint
  if (state.mistakes > 0) return PROMPTS.mistake
  return beat.prompt
}

function playBubbles(
  beat: Extract<Beat, { kind: 'play' }>,
  state: LessonState,
  current: boolean,
  id: string,
): Bubble[] {
  const answering = current && !state.solved
  if (beat.mode === 'show') {
    if (answering && state.mistakes > 0) return [{ id, text: followArrowText(beat.move), tone: 'warning' }]
    return [{ id, text: beat.prompt, tone: answering ? 'prompt' : 'success' }]
  }
  if (beat.mode === 'guess') {
    if (answering) return [{ id, text: beat.prompt, tone: 'prompt' }]
    // The verdict is said only on the guess just made; looking back, the explanation is enough.
    const verdict = current ? state.guessed : null
    const said: Bubble = { id, text: solvedText(beat.move, beat.explanation), tone: 'success' }
    if (!verdict) return [said]
    return [
      { id: `${id}v`, text: GUESS_VERDICTS[verdict], tone: verdict === 'miss' ? 'warning' : 'success' },
      said,
    ]
  }
  if (answering)
    return [{ id, text: questionText(state, beat), tone: state.mistakes > 0 ? 'warning' : 'prompt' }]
  return [{ id, text: solvedText(beat.move, beat.explanation), tone: 'success' }]
}

const quizAnswer = (quiz: Quiz): string =>
  quiz.explanation || (quiz.choices.find((choice) => choice.right)?.text ?? '')

function quizBubbles(
  beat: Extract<Beat, { kind: 'choose' }>,
  state: LessonState,
  current: boolean,
  id: string,
): Bubble[] {
  const question: Bubble = { id, text: beat.quiz.question, tone: 'prompt' }
  if (current && !state.solved)
    return state.wrongChoices.length > 0
      ? [question, { id: `${id}w`, text: PROMPTS.wrongChoice, tone: 'warning' }]
      : [question]
  return [question, { id: `${id}a`, text: quizAnswer(beat.quiz), tone: 'success' }]
}

/** What the coach says at a beat; `current`: the beat the lesson is at. */
function bubblesOf(beat: Beat, state: LessonState, current: boolean, id: string): Bubble[] {
  switch (beat.kind) {
    case 'say':
      return [{ id, text: beat.text, tone: 'coach' }]
    case 'reply':
      return beat.text ? [{ id, text: beat.text, tone: 'coach' }] : []
    case 'play':
      return playBubbles(beat, state, current, id)
    case 'choose':
      return quizBubbles(beat, state, current, id)
  }
}

export type ChoiceState = 'open' | 'wrong' | 'right'

export interface ChoiceView {
  text: string
  state: ChoiceState
}

/** A quiz's choices as the panel shows them, while the lesson is at one; null elsewhere. */
export function currentChoices(lesson: Lesson, state: LessonState): ChoiceView[] | null {
  const beat = currentBeat(lesson, state)
  if (beat?.kind !== 'choose' || state.paused) return null
  return beat.quiz.choices.map((choice, index) => ({
    text: choice.text,
    state: state.solved && choice.right ? 'right' : state.wrongChoices.includes(index) ? 'wrong' : 'open',
  }))
}

/** The coach's speech so far in the current line, oldest first. */
export function transcript(lesson: Lesson, state: LessonState): Bubble[] {
  const segment = currentSegment(lesson, state)
  if (!segment || state.paused) return []
  return segment.beats
    .slice(0, state.beat + 1)
    .flatMap((beat, index) => bubblesOf(beat, state, index === state.beat, String(index)))
}

/** Every line the coach can say in this lesson, once each: what the voice must be recorded for. */
export function lessonLines(lesson: Lesson): string[] {
  const lines = new Set<string>(Object.values(PROMPTS))
  for (const { beats } of lesson.segments) {
    for (const beat of beats) {
      if (beat.kind === 'say') lines.add(beat.text)
      if (beat.kind === 'reply' && beat.text) lines.add(beat.text)
      if (beat.kind === 'play' && beat.mode === 'show') {
        lines.add(beat.prompt)
        lines.add(followArrowText(beat.move))
      }
      if (beat.kind === 'play' && beat.mode === 'question') {
        lines.add(beat.prompt)
        lines.add(showMoveText(beat.move))
        lines.add(solvedText(beat.move, beat.explanation))
      }
      if (beat.kind === 'play' && beat.mode === 'guess') {
        lines.add(beat.prompt)
        for (const verdict of Object.values(GUESS_VERDICTS)) lines.add(verdict)
        lines.add(solvedText(beat.move, beat.explanation))
      }
      if (beat.kind === 'choose') {
        lines.add(beat.quiz.question)
        lines.add(PROMPTS.wrongChoice)
        lines.add(quizAnswer(beat.quiz))
      }
    }
  }
  return [...lines]
}

/** The moves of the current line that are on the board, for the move list. */
export function movesSoFar(lesson: Lesson, state: LessonState): readonly LineMove[] {
  const segment = currentSegment(lesson, state)
  const beat = currentBeat(lesson, state)
  if (!segment || !beat) return []
  const { moves } = segment.line
  switch (beat.kind) {
    case 'say':
      return moves.slice(0, moves.findLastIndex((move) => move.fenAfter === beat.fen) + 1)
    case 'reply':
      return moves.slice(0, moves.indexOf(beat.move) + 1)
    case 'play':
      return moves.slice(0, moves.indexOf(beat.move) + (state.solved ? 1 : 0))
    case 'choose':
      return moves.slice(0, moves.findLastIndex((move) => move.fenAfter === beat.fen) + 1)
  }
}

/** Silent reading speed, a little below the typical adult rate so nobody is hurried. */
const READING_MS_PER_WORD = 280
const READING_PAUSE_MS = 1_200

/** How long to leave a bubble on screen before moving on, when the coach is not reading it aloud. */
export const readingMs = (text: string): number =>
  READING_PAUSE_MS + text.split(/\s+/).filter(Boolean).length * READING_MS_PER_WORD
