/** On screen for the short "Three minutes. How many?" (docs/video/short-storm-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { button, inMain, skipWelcome, solvePuzzle } from './app.ts'
import type { VideoFilm } from './film.ts'
import { missPuzzle, quickSolve } from './guides.ts'
import { hookScene } from './shorts.ts'

export const film: VideoFilm = {
  format: 'tall',
  setup: skipWelcome,
  scenes: {
    1: hookScene('/puzzles/storm', async (d) => {
      await d.point(button(d, /^start/i))
    }),
    2: {
      act: async (d) => {
        await d.click(button(d, /^start/i), 500)
        await solvePuzzle(d, 200)
        await d.cue('A wrong move')
        await missPuzzle(d, 700)
        await d.cue('Solve five')
        while (d.remaining() > 3) await solvePuzzle(d, 200)
      },
    },
    3: {
      // The rest of the run goes on off camera, for a score worth showing; a few dozen puzzles on
      // one page can crash the tab, so the clock finishes the rest.
      before: async (d) => {
        const again = d.page.getByRole('button', { name: /^Play again/ })
        for (let puzzle = 0; puzzle < 22 && !(await again.isVisible()); puzzle += 1)
          await quickSolve(d).catch(() => undefined)
        await again.waitFor({ timeout: 200_000 })
        await d.wait(1200)
      },
      act: async (d) => {
        await d.point(inMain(d).getByText('puzzles solved').first())
        await d.cue('castlevision.app')
        await d.card('castlevision.app', 'Free chess training, in your browser', 500)
      },
    },
  },
}
