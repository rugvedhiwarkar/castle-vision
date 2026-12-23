/** On screen for the blunder puzzles and dashboard guide (docs/video/guide-puzzle-progress-script.md). */
/* oxlint-disable no-await-in-loop -- filming is one step after another, each on camera in turn */
import { button, inMain, navigate, radio, skipWelcome, solvePuzzle } from './app.ts'
import type { VideoFilm } from './film.ts'
import { closingScene, missPuzzle, nextPuzzle, pointFirst, solveSeveral, titleScene } from './guides.ts'

const heading = (d: Parameters<typeof inMain>[0], name: RegExp) =>
  inMain(d).getByRole('heading', { name }).first()

export const film: VideoFilm = {
  // Rated puzzles with a few misses, and a Storm run with one, so both pages have history.
  setup: async (d) => {
    await skipWelcome(d)
    await d.goto('/puzzles')
    for (let round = 0; round < 4; round += 1) {
      await solveSeveral(d, 3)
      await missPuzzle(d)
      await d.wait(1500)
      await nextPuzzle(d)
    }
    await d.goto('/puzzles/storm')
    await button(d, /^start/i).click()
    for (let puzzle = 0; puzzle < 5; puzzle += 1) await solvePuzzle(d, 300)
    await missPuzzle(d)
    await d.page.getByRole('button', { name: /^Play again/ }).waitFor({ timeout: 200_000 })
  },
  scenes: {
    1: titleScene('/puzzles/mistakes', 'Blunder puzzles and the dashboard'),
    2: {
      act: async (d) => {
        await d.point(heading(d, /^Missed puzzles/))
        await d.cue('from Storm')
        await d.point(inMain(d).getByText(/^\d+$/).first())
        await d.cue('your own games')
        await d.point(heading(d, /^From your games/))
      },
    },
    3: {
      act: async (d) => {
        await d.click(button(d, /^start review/i), 900)
        await solvePuzzle(d, 900)
        await d.cue('The oldest come first')
        await pointFirst(d, inMain(d).getByText(/\d+ (left|to go|waiting)/i), d.page.locator('cg-board'))
      },
    },
    4: {
      before: nextPuzzle,
      act: async (d) => {
        await missPuzzle(d, 1500)
        await d.cue('It comes round later')
        await pointFirst(d, inMain(d).getByText(/\d+ (left|to go|waiting)/i), d.page.locator('cg-board'))
      },
    },
    5: {
      act: async (d) => {
        await navigate(d, '/puzzles/dashboard')
        await d.point(heading(d, /rating/i))
        await d.cue('for the last week')
        await d.click(radio(d, '7 days'), 400)
        await d.cue('month')
        await d.click(radio(d, '30 days'), 400)
        await d.cue('or all time')
        await d.click(radio(d, 'All time'), 400)
        await d.cue('how many you played')
        await d.point(
          inMain(d)
            .getByText(/^played$/i)
            .first(),
        )
        await d.point(
          inMain(d)
            .getByText(/^solved$/i)
            .first(),
        )
      },
    },
    6: {
      act: async (d) => {
        await d.point(heading(d, /theme/i))
        await d.cue('your Storm results')
        await d.point(heading(d, /storm/i))
        await d.cue('The weakest themes')
        await d.point(heading(d, /theme/i))
      },
    },
    7: closingScene('Next,', 'The Woodpecker Method'),
  },
}
