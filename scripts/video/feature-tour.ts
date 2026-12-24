/** On screen for the feature tour (docs/video/feature-tour-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { Chess } from 'chess.js'
import type { Director } from '../lib/videoDirector.ts'
import {
  maiaReady,
  answerCoordinate,
  boardFen,
  bestButton,
  button,
  cacheMaia,
  closeSignInCards,
  fastestMate,
  importOperaGame,
  inMain,
  link,
  mainButton,
  navigate,
  openFromMenu,
  play,
  playFirstLegal,
  radio,
  rowHeader,
  skipWelcome,
  solvePuzzle,
  stepToMove,
  themeButton,
  warm,
} from './app.ts'
import type { VideoFilm } from './film.ts'
import { REST } from './guides.ts'

/** The Opera Game's review address, once scene 12 has imported and analysed it. */
let review = ''

/** A pawn move to d4, d5, e4 or e5: the move "A pawn in the centre" asks for, for either side. */
async function centrePawnMove(d: Director): Promise<string> {
  const prompt = await d.page
    .getByText(/to move: Find a move/)
    .first()
    .innerText()
  const chess = new Chess(await boardFen(d, prompt.startsWith('Black') ? 'b' : 'w'), { skipValidation: true })
  const move = chess
    .moves({ verbose: true })
    .filter(({ piece, to }) => piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(to))
    // The d-pawn first: in the exercises' first position, e4 drops a pawn.
    .toSorted((a, b) => Number(b.to.startsWith('d')) - Number(a.to.startsWith('d')))[0]
  if (!move) throw new Error('No pawn move to the centre here')
  return move.from + move.to
}

async function playMate(d: Director, pause = 700) {
  await d.page.locator('.cg-wrap.manipulable').first().waitFor()
  await d.wait(400)
  await play(d, fastestMate(await boardFen(d, 'w')), pause)
}

export const film: VideoFilm = {
  setup: async (d) => {
    await skipWelcome(d)
    await cacheMaia(d)
  },
  scenes: {
    1: {
      before: async (d) => {
        await d.goto('/')
        await closeSignInCards(d)
        await d.card('The full tour', 'Every part of Castle Vision', 0)
      },
      act: async (d) => {
        await d.wait(2200)
        await d.uncard()
        await d.cue('the plan')
        await d.point(d.page.getByRole('link', { name: 'Plan', exact: true }))
        await d.cue('training')
        await d.point(d.page.getByRole('button', { name: 'Train', exact: true }))
        await d.cue('playing')
        await d.point(d.page.getByRole('link', { name: 'Play', exact: true }))
        await d.cue('analysing')
        await d.point(d.page.getByRole('button', { name: 'Analyse', exact: true }))
        // The top bar's menus open on hover: away from them, so none is open over the next page.
        await d.point(REST, 600)
      },
    },
    2: {
      act: async (d) => {
        await d.click(d.page.getByRole('link', { name: 'Plan', exact: true }), 700)
        await d.cue('Pick how long')
        await d.click(radio(d, '30'), 500)
        await d.click(radio(d, '60'), 500)
        await d.cue('Below it')
        await d.point(inMain(d).getByRole('heading', { name: /report/ }))
        await d.cue('what to train next')
        await d.point(inMain(d).locator('cg-board').first())
        await d.cue('Click any session')
        await d.click(inMain(d).locator('a[href="/plan?session=coordinates"]').first(), 300)
        await d.click(inMain(d).getByRole('link', { name: 'Start', exact: true }), 500)
      },
    },
    3: {
      before: async (d) => {
        if (new URL(d.page.url()).pathname !== '/coordinates') await d.goto('/coordinates')
      },
      act: async (d) => {
        await d.click(button(d, /^Start/), 700)
        for (let answer = 0; answer < 4; answer += 1) await answerCoordinate(d)
        await d.cue('The beginner path')
        await d.click(button(d, /^End round/), 600)
        await d.click(d.page.locator('summary', { hasText: 'Beginner path' }).first(), 500)
        await d.point(button(d, /^Files/))
        await d.point(button(d, /^Ranks/), 500)
        await d.cue('to the whole board')
        await d.point(button(d, /^Whole board/))
      },
    },
    4: {
      before: async (d) => {
        await d.goto('/puzzles')
      },
      act: async (d) => {
        await solvePuzzle(d)
        await d.cue('Make them easier')
        await d.point(radio(d, 'Easiest'), 500)
        await d.point(radio(d, 'Hardest'), 500)
        await d.cue('Stuck?')
        await d.press('Enter', 1400)
        await d.click(button(d, /^Hint/), 900)
        await d.cue('or see the solution')
        await d.click(button(d, /^Show solution/), 900)
      },
    },
    5: {
      before: async (d) => {
        await d.goto('/puzzles/themes?group=motifs&theme=discoveredAttack')
      },
      act: async (d) => {
        await d.click(themeButton(d, 'Fork'), 300)
        await d.cue('back-rank')
        await d.click(link(d, 'Mate Patterns'), 300)
        await d.click(themeButton(d, 'Back Rank Mate'), 300)
        await d.cue('Puzzle Storm')
        await openFromMenu(d, 'Train', /^Puzzle Storm/)
        await d.point(button(d, /^start/i))
        await d.cue('The dashboard')
        await openFromMenu(d, 'Train', /^Puzzle Dashboard/)
        await d.point(inMain(d).getByText('All time', { exact: true }).first())
      },
    },
    6: {
      act: async (d) => {
        await openFromMenu(d, 'Train', /^Blunder Puzzles/)
        await d.point(inMain(d).getByRole('heading').first())
        await d.cue('And Woodpecker')
        await navigate(d, '/puzzles/woodpecker/new')
        await d.cue('one fixed set')
        await d.click(radio(d, /^Intermediate/), 500)
        await d.cue('again and again')
        await d.point(button(d, 'Create'))
        await d.cue('until the patterns')
        await d.click(button(d, 'Create'), 900)
      },
    },
    7: {
      before: async (d) => {
        await d.goto('/courses')
      },
      act: async (d) => {
        await d.cue('getting started')
        for (const category of ['Getting started', 'Openings', 'Middlegame', 'Endgames', 'Classic books']) {
          await d.click(mainButton(d, category), 250)
          await d.cue(category.toLowerCase(), 0.2)
        }
        await d.click(mainButton(d, 'All'), 300)
        await d.cue('A course page')
        await d.click(inMain(d).locator('a[href="/courses/vienna"]').first(), 700)
        await d.scroll(420, 1500)
        await d.cue('while lesson courses')
        await d.click(link(d, 'All courses'), 600)
        await d.click(inMain(d).locator('a[href="/courses/first-moves"]').first(), 700)
        await d.click(inMain(d).locator('summary', { hasText: 'The pieces' }), 300)
        await d.click(link(d, 'The rook'), 500)
        await d.point(link(d, /^Practice/))
      },
    },
    8: {
      before: async (d) => {
        await d.goto('/courses/vienna/learn/gambit-ng8')
        await d.wait(1200)
        await stepToMove(d)
      },
      act: async (d) => {
        await d.point(d.page.getByText(/king's pawn to e4/).first())
        await d.cue('then play the move yourself')
        await play(d, 'e2e4', 1200)
        await d.cue('Next is always')
        // Next, once the lesson shows it; the action bar it sits in otherwise.
        const next = button(d, /^(Next|Skip)/)
        await next.waitFor({ timeout: 3000 }).catch(() => undefined)
        await d.point(
          (await next.isVisible()) ? next : d.page.getByRole('group', { name: 'Lesson controls' }),
        )
        await d.cue('Enter, Space')
        await stepToMove(d)
        await play(d, 'b1c3', 900)
        await d.cue('in the daily review')
        await navigate(d, '/openings/review')
      },
    },
    9: {
      before: async (d) => {
        await d.goto('/opening-practice/centre-pawn/exercises')
        await maiaReady(d, '/opening-practice/centre-pawn/exercises')
        await d.page.locator('.cg-wrap.manipulable').first().waitFor()
      },
      act: async (d) => {
        await d.point(d.page.getByText(/Find a move that puts a pawn/).first(), 500)
        await play(d, await centrePawnMove(d), 900)
        await d.cue('In a play-out')
        await navigate(d, '/opening-practice/centre-pawn/play')
        await d.page.locator('.cg-wrap.manipulable').first().waitFor()
        await d.cue('I stop you')
        await play(d, 'a2a3', 900)
      },
    },
    10: {
      before: async (d) => {
        await warm(d, ['/endgames/queen-mate/drills', '/endgames/queen-mate'])
        await d.goto('/endgames')
      },
      act: async (d) => {
        await d.point(inMain(d).locator('a[href="/endgames?ending=queen-mate"]').first(), 500)
        await d.point(inMain(d).locator('a[href="/endgames?ending=rook-mate"]').first(), 400)
        await d.cue('Drill the key moves')
        await d.click(inMain(d).locator('a[href="/endgames?ending=queen-mate"]').first(), 400)
        await d.click(inMain(d).locator('a[href="/endgames/queen-mate/drills"]').first(), 500)
        await playMate(d)
        await d.cue('or play the ending out')
        await navigate(d, '/endgames/queen-mate')
        await playMate(d, 1500)
        await playMate(d)
      },
    },
    11: {
      before: async (d) => {
        await d.goto('/play')
        await d.page.getByRole('radio', { name: 'White', exact: true }).click()
        await d.page.getByText('Maia is ready').first().waitFor({ timeout: 120_000 })
      },
      act: async (d) => {
        await d.point(radio(d, 'Maia'))
        await d.cue('at the rating you choose')
        await d.point(d.page.getByLabel('Maia’s rating'))
        await d.cue('Or play me')
        await d.click(radio(d, 'Viktor'), 250)
        await d.click(button(d, /^Play Viktor/), 1200)
        await play(d, 'e2e4', 2200)
        await playFirstLegal(d, 'w', ['g1f3', 'd2d4', 'b1c3'], 1500)
      },
    },
    12: {
      before: async (d) => {
        review = await importOperaGame(d)
        await d.goto('/games')
      },
      act: async (d) => {
        await d.point(radio(d, 'Lichess'))
        await d.click(radio(d, 'Chess.com'), 500)
        await d.cue('or a pasted PGN')
        await d.point(d.page.getByPlaceholder('Paste one or more games in PGN'))
        await d.cue('Choose how many')
        await d.point(inMain(d).getByText('100', { exact: true }).first())
        await d.cue('which speeds')
        await d.point(inMain(d).getByText('Rapid', { exact: true }).first())
        await d.cue('Analysis only starts')
        await d.point(radio(d, 'Later'))
        await d.cue('in the background')
        await d.point(radio(d, 'Now'))
      },
    },
    13: {
      before: async (d) => {
        if (!review) review = await importOperaGame(d)
        await d.goto(review)
        await rowHeader(d, 'Game rating').waitFor()
      },
      act: async (d) => {
        await d.point(d.page.getByRole('table').first())
        await d.cue('how each phase')
        await d.point(rowHeader(d, 'Middlegame'))
        await d.cue('the rating your play matched')
        await d.point(rowHeader(d, 'Game rating'))
        await d.cue('Then step through')
        await d.click(button(d, 'Start review'), 500)
        // To 8.Nc3, an inaccuracy of Morphy's.
        for (let ply = 0; ply < 15; ply += 1) await d.press('ArrowRight', 110)
        await d.cue('explain what happened')
        await d.click(button(d, /^Explain/), 900)
        await d.cue('show the best move')
        await d.click(bestButton(d), 900)
        await d.cue('retry the position')
        await d.click(button(d, /^Retry/), 700)
        await d.cue('Play your own moves')
        await playFirstLegal(d, 'w', ['c1g5', 'e1g1', 'f1b5'], 900)
      },
    },
    14: {
      before: async (d) => {
        await d.goto('/analysis')
        await d.wait(1500)
      },
      act: async (d) => {
        for (const move of ['e2e4', 'e7e5', 'g1f3', 'b8c6']) await play(d, move, 450)
        await d.cue('Use the arrow keys')
        await d.press('ArrowLeft', 450)
        await d.press('ArrowLeft', 450)
        await d.cue('F to flip')
        await d.press('f', 900)
        await d.cue('The opening explorer')
        await openFromMenu(d, 'Analyse', /^Opening Explorer/)
        await d.point(d.page.getByText(/which moves real players choose/).first())
      },
    },
    15: {
      act: async (d) => {
        await openFromMenu(d, 'Analyse', /^Your Stats/)
        await d.cue('your games')
        await d.scroll(300, 1200)
        await d.cue('your Woodpecker sets')
        await d.scroll(300, 1200)
      },
    },
    16: {
      before: async (d) => {
        await d.goto('/')
        await closeSignInCards(d)
      },
      act: async (d) => {
        await d.point(d.page.getByText(/Today/).first())
        await d.cue('Everything you')
        await d.card('castlevision.app', 'Free, in your browser')
      },
    },
  },
}
