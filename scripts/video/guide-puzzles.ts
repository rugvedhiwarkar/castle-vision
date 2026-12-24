/** On screen for the puzzles guide (docs/video/guide-puzzles-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { button, radio, skipWelcome, solvePuzzle } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, nextPuzzle, puzzleReady, REST, tile, titleScene } from './guides.ts'

export const film: VideoFilm = {
  setup: skipWelcome,
  scenes: {
    1: titleScene('/puzzles', 'Puzzles'),
    2: {
      act: async (d) => {
        await d.point(d.page.locator('cg-board').first())
        await d.cue('Your opponent has just moved')
        await d.point(d.page.getByText(/to move — find the best move/).first())
        await d.cue('Your job')
        await d.point(d.page.locator('cg-board').first())
      },
    },
    3: {
      act: async (d) => {
        await solvePuzzle(d, 900)
        await d.cue('One wrong move')
        await d.point(REST)
      },
    },
    4: {
      act: async (d) => {
        await d.point(tile(d, 'Rating'))
        await d.cue('The question mark')
        await d.point(d.page.locator('main').getByText(/\d\?$/).first())
      },
    },
    5: {
      before: nextPuzzle,
      act: async (d) => {
        await d.point(radio(d, 'Easiest'))
        await d.cue('or harder ones')
        await d.point(radio(d, 'Hardest'))
        await d.cue('Change the difficulty')
        for (const choice of ['Easiest', 'Easier', 'Normal', 'Harder', 'Hardest'])
          await d.point(radio(d, choice), 350)
        await d.click(radio(d, 'Normal'), 400)
      },
    },
    6: {
      act: async (d) => {
        await d.click(radio(d, 'Black'), 900)
        await d.cue('Useful if')
        await d.click(radio(d, 'Random'), 400)
      },
    },
    7: {
      before: async (d) => {
        await nextPuzzle(d)
        await puzzleReady(d)
      },
      act: async (d) => {
        await d.cue('Hint shows')
        await d.click(button(d, /^Hint/), 900)
        await d.cue('press it again')
        await d.click(button(d, /^Show the move/), 900)
        await d.cue('and Show solution')
        await d.click(button(d, /^Show solution/), 900)
      },
    },
    8: {
      act: async (d) => {
        await d.click(d.page.getByRole('button', { name: 'Train', exact: true }), 500)
        await d.point(d.page.getByRole('link', { name: /^Blunder Puzzles/ }).first())
        await d.cue("I'll show you")
        await d.point(REST, 700)
      },
    },
    9: closingScene('Next,', 'Puzzle themes'),
  },
}
