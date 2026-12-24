/** On screen for the Puzzle Storm guide (docs/video/guide-puzzle-storm-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { button, inMain, skipWelcome, solvePuzzle } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, missPuzzle, pointFirst, REST, titleScene } from './guides.ts'

export const film: VideoFilm = {
  setup: skipWelcome,
  scenes: {
    1: titleScene('/puzzles/storm', 'Puzzle Storm', async (d) => {
      await d.cue('It trains you')
      await d.point(button(d, /^start/i))
    }),
    2: {
      act: async (d) => {
        await d.click(button(d, /^start/i), 600)
        await d.cue('Solve as many')
        for (let puzzle = 0; puzzle < 3; puzzle += 1) await solvePuzzle(d, 200)
      },
    },
    3: {
      act: async (d) => {
        await missPuzzle(d, 1200)
        await d.cue('So it')
        await solvePuzzle(d, 300)
      },
    },
    4: {
      act: async (d) => {
        for (let puzzle = 0; puzzle < 2; puzzle += 1) await solvePuzzle(d, 200)
        await d.cue('At five')
        await pointFirst(d, inMain(d).getByText(/combo/i))
        await solvePuzzle(d, 200)
      },
    },
    5: {
      // The rest of the three minutes runs out off camera.
      before: async (d) => {
        await d.page.getByRole('button', { name: /^Play again/ }).waitFor({ timeout: 200_000 })
        await d.wait(1500)
      },
      act: async (d) => {
        await d.point(inMain(d).getByText('puzzles solved').first())
        await d.cue('your best today')
        // The end screen marks a best of the day or of all time with a badge.
        await pointFirst(d, inMain(d).getByText(/record|best/i), inMain(d).getByText('puzzles solved'))
        await d.cue('and your best ever')
        await pointFirst(d, inMain(d).getByText(/all-time/i), inMain(d).getByText('puzzles solved'))
      },
    },
    6: {
      act: async (d) => {
        await pointFirst(d, d.page.getByLabel(/^Missed puzzle/), inMain(d).getByText(/missed/i))
        await d.cue('They go to blunder puzzles')
        await d.click(d.page.getByRole('button', { name: 'Train', exact: true }), 500)
        await d.point(d.page.getByRole('link', { name: /^Blunder Puzzles/ }).first())
        await d.point(REST, 700)
      },
    },
    7: {
      before: async (d) => {
        await d.page.keyboard.press('Escape')
        await d.page.evaluate('document.activeElement?.blur()')
      },
      act: async (d) => {
        await pointFirst(
          d,
          button(d, /^(start|again|play again|new run)/i),
          inMain(d).getByRole('heading').first(),
        )
      },
    },
    8: closingScene('Next,', 'Blunder puzzles and the dashboard'),
  },
}
