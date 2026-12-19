import { describe, expect, it } from 'vitest'
import { parseUci } from '@/lib/chess/uci'
import type { Course } from './course'
import {
  boardView,
  buildLesson,
  canHint,
  currentBeat,
  currentChoices,
  GUESS_VERDICTS,
  initialLessonState,
  isLowGuessScore,
  lessonGrade,
  lessonLines,
  lessonReducer,
  MAX_POINTS,
  movesSoFar,
  pointsFor,
  PROMPTS,
  readingMs,
  transcript,
  waitingFor,
  type Lesson,
  type LessonAction,
  type LessonState,
} from './lesson'
import { compileCourse } from './repertoire'

const PGN = `{Welcome to the Vienna.} {We play for the f-file.}
1. e4 {Take the centre.} e5 {Black copies.} 2. Nc3 {Develop.} Nf6 {Black attacks e4.}
3. f4 {[%ask How do we attack e5?] The gambit.} d5
( {Or Black can take.} 3... exf4 4. e5 {Chase the knight.} )
4. fxe5`

const chapterOf = (pgn: string, demo?: boolean) => {
  const course: Course = {
    id: 't',
    title: 'T',
    category: 'openings',
    kind: 'repertoire',
    side: 'white',
    level: { min: 400, max: 3000 },
    tagline: '',
    description: '',
    chapters: [{ id: 'c', title: 'C', summary: '', pgn, demo }],
  }
  const chapter = compileCourse(course).chapters[0]
  if (!chapter) throw new Error('no chapter')
  return chapter
}

const LESSON = buildLesson(chapterOf(PGN))

const run = (
  actions: LessonAction[],
  from: LessonState = initialLessonState(LESSON),
  lesson: Lesson = LESSON,
) => actions.reduce((state, action) => lessonReducer(lesson, state, action), from)

const NEXT: LessonAction = { type: 'next', limitReached: false }
const move = (uci: string): LessonAction => ({ type: 'move', move: parseUci(uci) })
const sans = (state: LessonState) => movesSoFar(LESSON, state).map((m) => m.san)
const texts = (state: LessonState) => transcript(LESSON, state).map((bubble) => bubble.text)

/** Beats of line 1: talk, talk, e4, e5, Nc3, Nf6, f4 (question), d5, fxe5. */
const AT_E4 = run([NEXT, NEXT])
const AT_F4 = run([move('e2e4'), NEXT, NEXT, move('b1c3'), NEXT, NEXT], AT_E4)

describe('buildLesson', () => {
  it('opens with the chapter talk, one bubble per paragraph', () => {
    const [first, second] = LESSON.segments[0]?.beats ?? []
    expect(first).toMatchObject({ kind: 'say', text: 'Welcome to the Vienna.' })
    expect(second).toMatchObject({ kind: 'say', text: 'We play for the f-file.' })
  })

  it('shows the player’s moves with their explanation, and asks only marked questions', () => {
    const plays = LESSON.segments[0]?.beats.filter((beat) => beat.kind === 'play') ?? []
    expect(plays.map((beat) => [beat.move.san, beat.mode, beat.prompt])).toEqual([
      ['e4', 'show', 'Take the centre.'],
      ['Nc3', 'show', 'Develop.'],
      ['f4', 'question', 'How do we attack e5?'],
      ['fxe5', 'show', 'Play fxe5.'],
    ])
    expect(plays[2]).toMatchObject({ explanation: 'The gambit.' })
  })

  it('explains the opponent’s moves after they are played', () => {
    const replies = LESSON.segments[0]?.beats.filter((beat) => beat.kind === 'reply') ?? []
    expect(replies.map((beat) => [beat.move.san, beat.text])).toEqual([
      ['e5', 'Black copies.'],
      ['Nf6', 'Black attacks e4.'],
      ['d5', ''],
    ])
  })

  it('says the earlier paragraphs of a long explanation before showing the move', () => {
    const lesson = buildLesson(chapterOf('1. e4 {First the idea.} {Then the move.}'))
    expect(lesson.segments[0]?.beats.map((beat) => beat.kind)).toEqual(['say', 'say', 'play'])
    expect(lesson.segments[0]?.beats[1]).toMatchObject({ text: 'First the idea.' })
    expect(lesson.segments[0]?.beats[2]).toMatchObject({ prompt: 'Then the move.' })
  })

  it('starts later lines where they branch, with the variation’s introduction', () => {
    const second = LESSON.segments[1]
    expect(second?.beats.map((beat) => beat.kind)).toEqual(['say', 'reply', 'play'])
    expect(second?.beats[0]).toMatchObject({
      text: "Let's go back to the position after 3.f4. Or Black can take.",
    })
    expect(LESSON.segments.map((segment) => segment.cardIds.length)).toEqual([4, 1])
  })

  it('can leave lines out', () => {
    const only = buildLesson(chapterOf(PGN), (line) => line.id === 'c/2')
    expect(only.segments.map((segment) => segment.lineNumber)).toEqual([2])
    expect(only.lineCount).toBe(2)
  })
})

describe('demo chapters', () => {
  const DEMO = buildLesson(chapterOf(PGN.replace('[%ask How do we attack e5?] ', ''), true))

  it('play both sides themselves and teach no cards', () => {
    const kinds = DEMO.segments.flatMap((segment) => segment.beats.map((beat) => beat.kind))
    expect(kinds).not.toContain('play')
    expect(DEMO.segments.flatMap((segment) => segment.cardIds)).toEqual([])
  })

  it('never wait for the player’s move', () => {
    let state = initialLessonState(DEMO)
    for (let step = 0; step < 50 && waitingFor(DEMO, state) !== 'done'; step++) {
      expect(waitingFor(DEMO, state)).not.toBe('move')
      state = lessonReducer(DEMO, state, NEXT)
    }
    expect(waitingFor(DEMO, state)).toBe('done')
  })

  it('cannot ask questions, since the player makes no moves', () => {
    expect(() => chapterOf(PGN, true)).toThrow(/cannot be a question/)
  })
})

describe('shown moves', () => {
  it('draw the move’s arrow and wait for the player to play it', () => {
    expect(waitingFor(LESSON, AT_E4)).toBe('move')
    expect(boardView(LESSON, AT_E4, 'white')?.shapes).toContainEqual({
      orig: 'e2',
      dest: 'e4',
      brush: 'green',
    })
    expect(texts(AT_E4).at(-1)).toBe('Take the centre.')
    expect(canHint(LESSON, AT_E4)).toBe(false)
    expect(run([{ type: 'hint' }], AT_E4)).toEqual(AT_E4)
  })

  it('ask again for the arrow’s move after a different one', () => {
    const wrong = run([move('d2d4')], AT_E4)
    expect(wrong).toMatchObject({ solved: false, mistakes: 1, hint: 0 })
    expect(texts(wrong).at(-1)).toBe('Not that one. Follow my arrow and play e4.')
  })

  it('move on by themselves once played, without points', () => {
    const played = run([move('e2e4')], AT_E4)
    expect(played).toMatchObject({ solved: true, points: 0 })
    expect(waitingFor(LESSON, played)).toBe('auto')
    expect(texts(played).at(-1)).toBe('Take the centre.')
  })
})

describe('questions', () => {
  it('ask without an arrow, and offer hints', () => {
    expect(currentBeat(LESSON, AT_F4)).toMatchObject({ kind: 'play', mode: 'question' })
    expect(texts(AT_F4).at(-1)).toBe('How do we attack e5?')
    expect(boardView(LESSON, AT_F4, 'white')?.shapes).toEqual([])
    expect(canHint(LESSON, AT_F4)).toBe(true)
    const hinted = run([{ type: 'hint' }], AT_F4)
    expect(boardView(LESSON, hinted, 'white')?.shapes).toEqual([{ orig: 'f2', brush: 'green' }])
    expect(texts(hinted).at(-1)).toBe(PROMPTS.hint)
  })

  it('award points and explain once answered', () => {
    const answered = run([move('f2f4')], AT_F4)
    expect(answered).toMatchObject({ solved: true, points: MAX_POINTS })
    expect(texts(answered).at(-1)).toBe('The gambit.')
    expect(waitingFor(LESSON, answered)).toBe('next')
  })

  it('reveal the answer step by step after repeated misses', () => {
    const missed = run([move('d2d4'), move('d2d3'), move('g1f3')], AT_F4)
    expect(missed.hint).toBe(2)
    expect(texts(missed).at(-1)).toBe('Play f4, the move my arrow shows.')
    expect(run([move('f2f4')], missed).points).toBe(2)
  })
})

describe('lessonReducer', () => {
  it('waits on talk and on the opponent’s explained moves', () => {
    expect(waitingFor(LESSON, initialLessonState(LESSON))).toBe('next')
    const e5 = run([move('e2e4'), NEXT], AT_E4)
    expect(currentBeat(LESSON, e5)).toMatchObject({ kind: 'reply', text: 'Black copies.' })
    expect(waitingFor(LESSON, e5)).toBe('next')
    expect(texts(e5).at(-1)).toBe('Black copies.')
  })

  it('plays unexplained opponent moves straight through', () => {
    const d5 = run([move('f2f4'), NEXT], AT_F4)
    expect(currentBeat(LESSON, d5)).toMatchObject({ kind: 'reply', text: '' })
    expect(waitingFor(LESSON, d5)).toBe('auto')
  })

  it('pauses between lines when today’s new moves are used up, until resumed', () => {
    const lastMove = run([move('f2f4'), NEXT, NEXT, NEXT, move('f4e5')], AT_F4)
    expect(lastMove).toMatchObject({ segment: 0, solved: true })
    const paused = run([{ type: 'next', limitReached: true }], lastMove)
    expect(paused).toMatchObject({ segment: 1, beat: 0, paused: true })
    expect(waitingFor(LESSON, paused)).toBe('paused')
    expect(run([NEXT], paused)).toEqual(paused)
    expect(waitingFor(LESSON, run([{ type: 'resume' }], paused))).toBe('next')
  })

  it('finishes after the last line', () => {
    const lastLine = { ...initialLessonState(LESSON), segment: 1 }
    const done = run([NEXT, NEXT, move('e4e5'), NEXT], lastLine)
    expect(done.done).toBe(true)
    expect(waitingFor(LESSON, done)).toBe('done')
  })

  it('steps back to a played move, and restarts a line', () => {
    const later = run([move('e2e4'), NEXT], AT_E4)
    expect(run([{ type: 'back' }], later)).toMatchObject({ beat: 2, solved: true })
    expect(run([{ type: 'restartLine' }], later)).toMatchObject({ beat: 0, solved: false })
    expect(run([{ type: 'back' }])).toEqual(initialLessonState(LESSON))
  })

  it('treats a lesson with no lines as done', () => {
    const empty = buildLesson(chapterOf(PGN), () => false)
    expect(waitingFor(empty, initialLessonState(empty))).toBe('done')
  })
})

describe('lessonLines', () => {
  const lines = lessonLines(LESSON)

  it('lists every line once', () => {
    expect(new Set(lines).size).toBe(lines.length)
    expect(lines).toEqual(expect.arrayContaining(Object.values(PROMPTS)))
  })

  it('covers what a lesson actually shows, mistakes and hints included', () => {
    let state = initialLessonState(LESSON)
    const shown = new Set<string>()
    const step = (action: LessonAction) => {
      state = lessonReducer(LESSON, state, action)
      transcript(LESSON, state).forEach((bubble) => shown.add(bubble.text))
    }
    transcript(LESSON, state).forEach((bubble) => shown.add(bubble.text))
    while (!state.done) {
      const beat = currentBeat(LESSON, state)
      if (waitingFor(LESSON, state) === 'move' && beat?.kind === 'play') {
        step(move('a2a3'))
        step({ type: 'hint' })
        step({ type: 'hint' })
        step({ type: 'move', move: beat.move.uci })
      } else {
        step(NEXT)
      }
    }
    expect([...shown].filter((text) => !lines.includes(text))).toEqual([])
  })
})

describe('movesSoFar', () => {
  it('follows the board through the line', () => {
    expect(sans(initialLessonState(LESSON))).toEqual([])
    expect(sans(AT_E4)).toEqual([])
    expect(sans(run([move('e2e4')], AT_E4))).toEqual(['e4'])
    expect(sans(run([move('e2e4'), NEXT], AT_E4))).toEqual(['e4', 'e5'])
  })

  it('includes the shared moves when a later line starts at its branch point', () => {
    expect(sans({ ...initialLessonState(LESSON), segment: 1 })).toEqual(['e4', 'e5', 'Nc3', 'Nf6', 'f4'])
  })
})

describe('scoring', () => {
  it('awards fewer points after mistakes or hints', () => {
    expect(pointsFor(0, 0)).toBe(10)
    expect(pointsFor(1, 0)).toBe(5)
    expect(pointsFor(0, 1)).toBe(5)
    expect(pointsFor(0, 2)).toBe(2)
  })

  it('seeds memory as good only for a clean first play', () => {
    expect(lessonGrade(0, 0)).toBe('good')
    expect(lessonGrade(1, 0)).toBe('hard')
    expect(lessonGrade(0, 2)).toBe('hard')
  })
})

describe('readingMs', () => {
  it('gives longer bubbles more time', () => {
    expect(readingMs('Black castles.')).toBe(1_200 + 2 * 280)
    expect(readingMs('one two three four five six')).toBeGreaterThan(readingMs('one two'))
    expect(readingMs('')).toBe(1_200)
  })
})

describe('chapters with several example positions', () => {
  // Two positions where White plays the same move, Kd3, from different squares.
  const EXAMPLES = `[FEN "8/8/8/8/8/8/4K3/4k3 w - - 0 1"]

{The chapter begins.} {The king leads.} 1. Kd3 {Forward.} *

[FEN "8/8/8/8/8/8/3K4/4k3 w - - 0 1"]

{A second position.} 1. Kd3 {Forward again.} *`
  const lesson = buildLesson(chapterOf(EXAMPLES))

  it('starts each example from its own position, with its own introduction', () => {
    expect(lesson.segments).toHaveLength(2)
    const [first, second] = lesson.segments.map((segment) => segment.beats[0])
    expect(first).toMatchObject({
      kind: 'say',
      text: 'The chapter begins.',
      fen: '8/8/8/8/8/8/4K3/4k3 w - - 0 1',
    })
    expect(second).toMatchObject({
      kind: 'say',
      text: 'A second position.',
      fen: '8/8/8/8/8/8/3K4/4k3 w - - 0 1',
    })
  })

  it('does not treat the same move from another position as a shared line', () => {
    const second = lesson.segments[1]
    expect(second?.beats.some((beat) => beat.kind === 'play' && beat.move.san === 'Kd3')).toBe(true)
  })
})

/** The board at a beat of a chapter's first line. */
const viewAt = (pgn: string, beat = 0) => {
  const lesson = buildLesson(chapterOf(pgn))
  return boardView(lesson, { ...initialLessonState(lesson), beat }, 'white')
}

describe('the coach pointing at what he names', () => {
  it('draws the player’s moves in blue, and tints the pieces and squares he names', () => {
    const view = viewAt(`{Then your knight to f3, and your queen. Watch d5.} 1. e4 *`)
    expect(view?.shapes).toEqual([{ orig: 'g1', dest: 'f3', brush: 'blue' }])
    expect(view?.squares).toEqual(['d1', 'd5'])
  })

  it('draws his own moves in yellow, and a check as a red line to the king', () => {
    const view = viewAt(`{Watch for my queen check from h4.} 1. e4 *`)
    expect(view?.shapes).toEqual([
      { orig: 'd8', dest: 'h4', brush: 'yellow' },
      { orig: 'h4', dest: 'e1', brush: 'red' },
    ])
  })

  it('leaves out what the lesson’s own arrow already shows', () => {
    const view = viewAt(`1. e4 {Push your pawn to e4, from e2. Your queen comes later.} *`, 1)
    expect(view?.shapes).toEqual([{ orig: 'e2', dest: 'e4', brush: 'green' }])
    expect(view?.squares).toEqual(['d1'])
  })

  it('shows only the author’s shapes where the author drew some', () => {
    const view = viewAt(`{[%csl Rd5] Your knight to f3, and d5.} 1. e4 *`)
    expect(view?.shapes).toEqual([{ orig: 'd5', brush: 'red' }])
    expect(view?.squares).toEqual([])
  })

  it('draws no arrows while a question waits, so they cannot give the answer away', () => {
    const view = viewAt(
      `1. e4 {[%ask Not your knight to f3: find a pawn move that eyes d5.] Pawn to e4.} *`,
      1,
    )
    expect(view?.shapes).toEqual([])
    expect(view?.squares).toEqual(['d5'])
  })

  it('never tints the square a waiting question asks for', () => {
    const view = viewAt(`1. e4 {[%ask Push your pawn to e4, and keep an eye on d5.] Pawn to e4.} *`, 1)
    expect(view?.squares).toEqual(['d5'])
  })
})

describe('the author’s drawings', () => {
  it('go with the paragraph they are written in', () => {
    const intro = `{Welcome.} {[%cal Rd8h4] Watch h4.} 1. e4 *`
    expect(viewAt(intro, 0)?.shapes).toEqual([])
    expect(viewAt(intro, 1)?.shapes).toEqual([{ orig: 'd8', dest: 'h4', brush: 'red' }])

    const reply = `1. e4 e5 {I copy you.} {[%cal Ye5d4] Next I aim at d4.} *`
    expect(viewAt(reply, 2)).toMatchObject({ shapes: [], squares: [] })
    expect(viewAt(reply, 3)?.shapes).toEqual([{ orig: 'e5', dest: 'd4', brush: 'yellow' }])
  })

  it('keep a shown move’s explanation and its prompt apart', () => {
    const pgn = `1. e4 {[%cal Bd2d4] The centre first.} {[%cal Rf1c4] Push your pawn.} *`
    expect(viewAt(pgn, 1)?.shapes).toEqual([{ orig: 'd2', dest: 'd4', brush: 'blue' }])
    expect(viewAt(pgn, 2)?.shapes).toEqual([
      { orig: 'e2', dest: 'e4', brush: 'green' },
      { orig: 'f1', dest: 'c4', brush: 'red' },
    ])
  })

  it('wait for a question’s answer, so they cannot give it away', () => {
    const pgn = `1. e4 {[%ask Which pawn?] [%cal Rd1h5] Pawn to e4. It opens the queen.} *`
    const lesson = buildLesson(chapterOf(pgn))
    const asked = { ...initialLessonState(lesson), beat: 1 }
    expect(boardView(lesson, asked, 'white')?.shapes).toEqual([])
    expect(boardView(lesson, { ...asked, solved: true }, 'white')?.shapes).toEqual([
      { orig: 'd1', dest: 'h5', brush: 'red' },
    ])
  })
})

describe('guessing a master’s move and the structure quiz', () => {
  const GUESS_PGN = `{A master game.} 1. e4 e5 2. Nf3 {[%guess Guess the move.] [%near b1c3] The knight.} Nc6
{[%quiz Which plan?|Attack on the queenside.|*Open the centre with d4.|Push the h-pawn.] [%why The centre opens.]}
3. d4`
  const lesson = buildLesson(chapterOf(GUESS_PGN))
  const play = (actions: LessonAction[]) =>
    actions.reduce((state, action) => lessonReducer(lesson, state, action), initialLessonState(lesson))
  // Beats: talk, e4 (shown), e5, Nf3 (guess), Nc6, quiz, d4 (shown).
  const atGuess = play([NEXT, move('e2e4'), NEXT, NEXT])

  it('asks for a guess without hints and accepts any move', () => {
    expect(currentBeat(lesson, atGuess)).toMatchObject({
      kind: 'play',
      mode: 'guess',
      prompt: 'Guess the move.',
    })
    expect(canHint(lesson, atGuess)).toBe(false)
    const missed = lessonReducer(lesson, atGuess, move('d2d4'))
    expect(missed).toMatchObject({ solved: true, guessed: 'miss', guessPoints: 0, guessMax: MAX_POINTS })
    expect(boardView(lesson, missed, 'white')?.fen).toContain('5N2')
  })

  it('scores the master’s move in full and a near move by half', () => {
    expect(lessonReducer(lesson, atGuess, move('g1f3'))).toMatchObject({ guessed: 'master', guessPoints: 10 })
    expect(lessonReducer(lesson, atGuess, move('b1c3'))).toMatchObject({ guessed: 'near', guessPoints: 5 })
  })

  it('says the verdict first, then the explanation', () => {
    const near = lessonReducer(lesson, atGuess, move('b1c3'))
    expect(
      transcript(lesson, near)
        .slice(-2)
        .map((bubble) => bubble.text),
    ).toEqual([GUESS_VERDICTS.near, 'The knight.'])
  })

  it('waits for a quiz answer, counts wrong picks, and explains the right one', () => {
    const atQuiz = play([NEXT, move('e2e4'), NEXT, NEXT, move('g1f3'), NEXT, NEXT])
    expect(waitingFor(lesson, atQuiz)).toBe('choose')
    expect(currentChoices(lesson, atQuiz)?.map((choice) => choice.state)).toEqual(['open', 'open', 'open'])
    const wrong = lessonReducer(lesson, atQuiz, { type: 'choose', index: 0 })
    expect(currentChoices(lesson, wrong)?.[0]?.state).toBe('wrong')
    expect(transcript(lesson, wrong).at(-1)?.text).toBe(PROMPTS.wrongChoice)
    const right = lessonReducer(lesson, wrong, { type: 'choose', index: 1 })
    expect(right.points - wrong.points).toBe(pointsFor(1, 0))
    expect(waitingFor(lesson, right)).toBe('next')
    expect(transcript(lesson, right).at(-1)?.text).toBe('The centre opens.')
  })

  it('records the quiz and the guess verdicts for the voice', () => {
    const lines = lessonLines(lesson)
    expect(lines).toEqual(expect.arrayContaining(['Which plan?', 'The centre opens.', GUESS_VERDICTS.master]))
  })

  it('brings the idea back when under half the guess points were won', () => {
    expect(isLowGuessScore(10, 30)).toBe(true)
    expect(isLowGuessScore(15, 30)).toBe(false)
    expect(isLowGuessScore(0, 0)).toBe(false)
  })

  it('rejects a quiz without exactly one right choice', () => {
    expect(() => chapterOf('1. e4 {[%quiz Q?|A|B]} e5')).toThrow(/quiz/)
  })
})
