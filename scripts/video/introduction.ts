/** On screen for the introduction video (docs/video/introduction-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import {
  boardFen,
  cacheMaia,
  closeSignInCards,
  fastestMate,
  bestButton,
  button,
  importOperaGame,
  link,
  openFromMenu,
  play,
  playFirstLegal,
  radio,
  solvePuzzle,
  stepToMove,
  warm,
} from './app.ts'
import type { VideoFilm } from './film.ts'

let review = ''

export const film: VideoFilm = {
  // The welcome is filmed live, so the profile starts empty; only Maia is fetched ahead.
  setup: cacheMaia,
  scenes: {
    1: {
      before: async (d) => {
        await d.goto('/welcome')
        await d.card('Castle Vision', 'Free chess training for every level', 0)
      },
      act: async (d) => {
        await d.wait(2600)
        await d.uncard()
        await d.point(d.page.getByText('Welcome to Castle Vision!').first())
      },
    },
    2: {
      act: async (d) => {
        await d.click(button(d, 'Let’s set up'))
        await d.cue('your name')
        await d.type(d.page.getByLabel('Name').first(), 'Sam', 55)
        await d.click(button(d, 'Next'))
        await d.cue('how much chess')
        await d.point(radio(d, 'Club player'))
        await d.cue('Not sure')
        await d.point(button(d, /Find my level/))
        await d.cue('There is no account')
        await d.click(radio(d, 'Improving'), 200)
        await d.click(button(d, 'Next'), 700)
        await d.click(button(d, 'Next'), 300)
        await d.click(button(d, 'Later'), 300)
        await d.click(button(d, 'Later'), 200)
      },
    },
    3: {
      act: async (d) => {
        await d.click(link(d, 'Go to Home'), 900)
        await d.click(d.page.getByRole('link', { name: 'Plan', exact: true }), 600)
        await d.cue('twenty minutes')
        await d.click(radio(d, '20'))
        await d.cue('an hour and a half')
        await d.click(radio(d, '90'))
      },
    },
    4: {
      act: async (d) => {
        await openFromMenu(d, 'Train', /^Courses/)
        await d.cue('First Moves')
        await d.point(d.page.getByText('First Moves', { exact: true }).first())
        await d.cue('opening principles')
        await d.point({ x: 700, y: 430 }, 400)
        await d.scroll(330, 1300)
        await d.cue('the middlegame')
        await d.scroll(330, 1300)
        await d.cue('the endgames')
        await d.scroll(220, 1100)
        await d.cue('Each course says')
        await d.point(d.page.getByText(/Rated 800.1300/).first())
      },
    },
    5: {
      before: async (d) => {
        await d.goto('/courses/opening-principles/learn/centre')
        await d.wait(1200)
        await stepToMove(d)
      },
      act: async (d) => {
        await d.point(d.page.getByText('Pawn to e4').first())
        await d.cue('you play the moves')
        await d.move('e2', 'e4')
        await d.cue('Afterwards')
        await d.press('Enter', 1200)
        await d.press('Enter', 600)
      },
    },
    6: {
      before: async (d) => {
        await d.goto('/puzzles')
      },
      act: async (d) => {
        await solvePuzzle(d)
        await d.cue('Drill one theme')
        await d.click(d.page.getByRole('button', { name: 'Train', exact: true }), 300)
        await d.point(link(d, /^Puzzle Themes/))
        await d.cue('race the clock')
        await d.point(link(d, /^Puzzle Storm/))
        await d.cue('try Woodpecker')
        await d.point(link(d, /^Woodpecker/))
      },
    },
    7: {
      before: async (d) => {
        await d.goto('/play')
        await d.page.getByRole('radio', { name: 'White', exact: true }).click()
        await d.page.getByText('Maia is ready').first().waitFor({ timeout: 120_000 })
      },
      act: async (d) => {
        await d.point(radio(d, 'Maia'))
        await d.cue('like a person at your rating')
        await d.point(d.page.getByLabel('Maia’s rating'))
        await d.cue('Or play me')
        await d.click(radio(d, 'Viktor'), 250)
        await d.click(button(d, /^Play Viktor/), 1200)
        await playFirstLegal(d, 'w', ['e2e4'], 400)
      },
    },
    8: {
      before: async (d) => {
        review = await importOperaGame(d)
        await d.goto('/games')
      },
      act: async (d) => {
        await d.point(radio(d, 'Lichess'))
        await d.cue('paste one in')
        await d.point(d.page.getByPlaceholder('Paste one or more games in PGN'))
        await d.cue('Stockfish analyses them')
        await d.click(d.page.locator(`a[href="${review}"]`).first(), 1200)
        await d.point(d.page.getByText(/Accuracy and move marks/).first())
        await d.cue('Step through the game')
        await d.click(button(d, 'Start review'), 400)
        // To 8.Nc3, an inaccuracy of Morphy's: Best and Retry have nothing to offer on a best or book move.
        for (let ply = 0; ply < 15; ply += 1) await d.press('ArrowRight', 90)
        await d.cue('see the better move')
        await d.click(bestButton(d), 900)
        await d.cue('try the position again')
        await d.click(button(d, /^Retry/), 600)
      },
    },
    9: {
      before: async (d) => {
        await warm(d, ['/endgames', '/endgames/queen-mate'])
        await d.goto('/analysis')
        await d.wait(1500)
      },
      act: async (d) => {
        await d.move('e2', 'e4', undefined, 700)
        await d.move('e7', 'e5', undefined, 700)
        await d.move('g1', 'f3', undefined, 900)
        await d.cue('And in endgame practice')
        await openFromMenu(d, 'Train', /^Endgames/)
        await d.click(d.page.locator('a[href="/endgames?ending=queen-mate"]').first(), 300)
        await d.click(d.page.locator('a[href="/endgames/queen-mate"]').first(), 900)
        await d.page.locator('.cg-wrap.manipulable').first().waitFor()
        await play(d, fastestMate(await boardFen(d, 'w')))
      },
    },
    10: {
      before: async (d) => {
        await d.goto('/')
        await closeSignInCards(d)
      },
      act: async (d) => {
        await d.point(d.page.getByText('This Week').first())
        await d.cue('Open castle vision dot app')
        await d.card('castlevision.app', 'Free, in your browser')
      },
    },
  },
}
